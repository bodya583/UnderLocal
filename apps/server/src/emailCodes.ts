// PR 13: single-use codes, tied to the existing guest session instead of a second identity store.
import {
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { hash, verify, argon2id } from 'argon2';
import type { PoolClient } from 'pg';
import { Fault } from './db.ts';
import { configured } from './mail/gmail.ts';
import { mailer, windowsGmail } from './mail/index.ts';
import { codeEmail } from './mail/codeEmail.ts';
import { normalize, uuid } from '@underlocal/contracts/fynway';

const pepper = randomBytes(32); // outstanding challenges expire on server restart
const digest = (id: string, code: string) =>
  createHmac('sha256', pepper)
    .update(id + ':' + code)
    .digest();
const dummy = hash(randomUUID(), { type: argon2id });
type Challenge = {
  id: string;
  email: string;
  purpose: 'login' | 'signup';
  member: string | null;
  password_hash: string;
  code_hash: string;
  attempts: number;
  wait: number;
};
async function find(
  db: PoolClient,
  session: string,
  id: unknown,
): Promise<Challenge> {
  if (!uuid.safeParse(id).success) throw new Fault(410, 'CODE_EXPIRED');
  const {
    rows: [c],
  } = await db.query<Challenge>(
    `SELECT *, ceil(extract(epoch from sent_at + interval '60 seconds' - now()))::int AS wait
 FROM guest_email_code WHERE id=$1 AND session_digest=$2 AND expires_at>now() FOR UPDATE`,
    [id, session],
  );
  if (!c) throw new Fault(410, 'CODE_EXPIRED');
  return c;
}
export async function startCode(
  db: PoolClient,
  session: string,
  action: string,
  body: Record<string, unknown>,
) {
  if (windowsGmail && !configured())
    throw new Fault(503, 'MAIL_SETUP_REQUIRED');
  let email: string,
    passwordHash: string,
    member: string | null = null,
    purpose: 'login' | 'signup';
  if (action === 'resend') {
    const c = await find(db, session, body.challengeId);
    if (c.wait > 0) throw new Fault(429, 'RATE_LIMITED');
    ({ email, password_hash: passwordHash, member, purpose } = c);
  } else {
    email = typeof body.email === 'string' ? normalize(body.email) : '';
    const password = body.password;
    if (
      !/^[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) ||
      email.length > 254 ||
      typeof password !== 'string' ||
      !password.length ||
      password.length > 128
    )
      throw new Fault(422, 'VALIDATION');
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [email]);
    const {
      rows: [user],
    } = await db.query(
      'SELECT id,hash FROM guest_user WHERE login=$1 AND active',
      [email],
    );
    if (action === 'register') {
      if (password.length < 15) throw new Fault(422, 'VALIDATION');
      if (user) throw new Fault(409, 'LOGIN_UNAVAILABLE');
      purpose = 'signup';
      passwordHash = await hash(password, { type: argon2id });
    } else {
      if (!(await verify(user?.hash ?? (await dummy), password)) || !user)
        throw new Fault(401, 'INVALID_CREDENTIALS');
      member = user.id;
      passwordHash = user.hash;
      purpose = 'login';
    }
  }
  const code = String(randomInt(1000000)).padStart(6, '0'),
    id = randomUUID();
  await db.query('DELETE FROM guest_email_code WHERE expires_at<=now()');
  const result = await db.query(
    `INSERT INTO guest_email_code(id,session_digest,email,purpose,password_hash,member,code_hash,expires_at)
 VALUES ($1,$2,$3,$4,$5,$6,$7,now()+interval '10 minutes')
 ON CONFLICT(email) DO UPDATE SET id=excluded.id,session_digest=excluded.session_digest,purpose=excluded.purpose,password_hash=excluded.password_hash,member=excluded.member,code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0,sent_at=now()
 WHERE guest_email_code.sent_at <= now()-interval '60 seconds'`,
    [
      id,
      session,
      email,
      purpose,
      passwordHash,
      member,
      digest(id, code).toString('hex'),
    ],
  );
  if (!result.rowCount) throw new Fault(429, 'RATE_LIMITED');
  try {
    await mailer.send(codeEmail(email, code, purpose, 10));
  } catch {
    throw new Fault(502, 'MAIL_FAILED');
  }
  return { challengeId: id, email, resendIn: 60 };
}
export async function checkCode(
  db: PoolClient,
  session: string,
  body: Record<string, unknown>,
): Promise<{ error: string } | { member: string }> {
  const c = await find(db, session, body.challengeId);
  if (c.attempts >= 5) return { error: 'CODE_LOCKED' as const };
  if (
    typeof body.code !== 'string' ||
    !/^\d{6}$/.test(body.code) ||
    !timingSafeEqual(Buffer.from(c.code_hash, 'hex'), digest(c.id, body.code))
  ) {
    await db.query(
      'UPDATE guest_email_code SET attempts=attempts+1 WHERE id=$1',
      [c.id],
    );
    return { error: c.attempts === 4 ? 'CODE_LOCKED' : 'CODE_WRONG' };
  }
  const {
    rows: [user],
  } =
    c.purpose === 'signup'
      ? await db.query(
          'INSERT INTO guest_user(login,hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id',
          [c.email, c.password_hash],
        )
      : await db.query(
          'SELECT id FROM guest_user WHERE id=$1 AND active AND hash=$2 FOR UPDATE',
          [c.member, c.password_hash],
        );
  if (!user) throw new Fault(409, 'LOGIN_UNAVAILABLE');
  await db.query('DELETE FROM guest_session WHERE digest=$1', [session]);
  return { member: user.id as string };
}
