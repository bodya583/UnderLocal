import express, { type Request, type Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { parseCookie } from 'cookie';
import { rateLimit } from 'express-rate-limit';
import { hash, verify, argon2id } from 'argon2';
import { login } from '@underlocal/contracts/editor';
import { normalize } from '@underlocal/contracts/fynway';
import type { PoolClient } from 'pg';
import { atomic, Fault } from './db.ts';
import { edit } from './edit.ts';
const site = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173');
const secure = site.protocol === 'https:';
if (!secure && !(site.protocol === 'http:' && site.hostname === '127.0.0.1'))
  throw Error('HTTPS required');
const options = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
const name = secure ? '__Host-fynway' : 'fynway';
const fresh = () => randomBytes(32).toString('base64url');
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const dummy = hash(fresh(), { type: argon2id });
type Session = {
  member: string | null;
  csrf: string;
  digest: string;
  active: boolean;
};
async function current(
  db: PoolClient,
  req: Request,
): Promise<Session | undefined> {
  const raw = parseCookie(req.headers.cookie ?? '')[name];
  if (!raw) return;
  const result = await db.query(
    `SELECT s.digest,s.csrf,s.member,u.active FROM team_session s LEFT JOIN team_user u ON u.id=s.member AND u.role='team' WHERE s.digest=$1 AND idle>now() AND expires>now() FOR UPDATE OF s`,
    [digest(raw)],
  );
  return result.rows[0];
}
function check(req: Request, s?: Session) {
  if (
    req.get('Origin') !== site.origin ||
    !s ||
    req.get('X-CSRF-Token') !== s.csrf
  )
    throw new Fault(403, 'CSRF_REJECTED');
  if (!req.is('application/json')) throw new Fault(415, 'UNSUPPORTED_MEDIA');
}
async function issue(db: PoolClient, member: string | null) {
  const token = fresh(),
    csrf = fresh();
  await db.query(
    'DELETE FROM team_session WHERE idle<=now() OR expires<=now()',
  );
  await db.query(
    'INSERT INTO team_session(digest,csrf,member) VALUES($1,$2,$3)',
    [digest(token), csrf, member],
  );
  return { token, member, csrf };
}
function send(
  res: Response,
  s: { member: string | null; csrf: string; token?: string },
) {
  if (s.token) res.cookie(name, s.token, options);
  res.json({
    data: {
      user: s.member ? { id: s.member, role: 'team' } : null,
      csrfToken: s.csrf,
    },
  });
}
export const team = express.Router();
const throttle = (limit: number, windowMs = 60000, account = false) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
    ...(account
      ? {
          keyGenerator: (req: Request) =>
            digest(
              typeof req.body?.login === 'string'
                ? normalize(req.body.login)
                : '',
            ),
        }
      : {}),
  });
team.use(throttle(180));
team.get('/session', async (req, res) => {
  send(
    res,
    await atomic(async (db) => {
      const s = await current(db, req);
      if (s && (!s.member || s.active)) return s;
      return issue(db, null);
    }),
  );
});
const small = express.json({ limit: '16kb' });
team.post(
  '/login',
  small,
  throttle(10, 900000),
  throttle(10, 900000, true),
  async (req, res) => {
    const result = await atomic(async (db) => {
      const s = await current(db, req);
      check(req, s);
      const parsed = login.safeParse(req.body);
      if (!parsed.success) throw new Fault(401, 'INVALID_CREDENTIALS');
      const {
        rows: [user],
      } = await db.query(
        "SELECT id,hash FROM team_user WHERE login=$1 AND active AND role='team'",
        [normalize(parsed.data.login)],
      );
      if (
        !(await verify(user?.hash ?? (await dummy), parsed.data.password)) ||
        !user
      )
        throw new Fault(401, 'INVALID_CREDENTIALS');
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [user.id]);
      if (
        !(
          await db.query(
            'SELECT 1 FROM team_user WHERE id=$1 AND active AND hash=$2',
            [user.id, user.hash],
          )
        ).rowCount
      )
        throw new Fault(401, 'INVALID_CREDENTIALS');
      await db.query('DELETE FROM team_session WHERE digest=$1', [s!.digest]);
      return issue(db, user.id);
    });
    send(res, result);
  },
);
team.use(async (req, res, next) => {
  const s = await atomic(async (db) => {
    const s = await current(db, req);
    if (!s?.member) throw new Fault(401, 'AUTH_REQUIRED');
    if (!s.active) throw new Fault(403, 'FORBIDDEN');
    if (req.method !== 'GET' && req.method !== 'HEAD') check(req, s);
    await db.query(
      "UPDATE team_session SET idle=now()+interval '30 minutes' WHERE digest=$1",
      [s.digest],
    );
    return s;
  });
  res.locals.actor = s.member;
  next();
});
team.post('/logout', small, async (req, res) => {
  if (!req.body || Object.keys(req.body).length)
    throw new Fault(400, 'BAD_REQUEST');
  await atomic(async (db) => {
    const s = await current(db, req);
    check(req, s);
    await db.query('DELETE FROM team_session WHERE digest=$1', [s!.digest]);
  });
  res.clearCookie(name, options).json({ data: { signedOut: true } });
});
const writes = rateLimit({
  windowMs: 60000,
  limit: 60,
  keyGenerator: (_req, res) => res.locals.actor,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
});
team.use((req, res, next) =>
  req.method === 'GET' ? next() : writes(req, res, next),
);
team.use(express.json({ limit: '512kb' }));
team.all(
  ['/places', '/places/:id', '/places/:id/:action'],
  async (req, res) => {
    const result = await atomic(async (db) => {
      const s = await current(db, req);
      if (!s?.member || s.member !== res.locals.actor || !s.active)
        throw new Fault(401, 'SESSION_EXPIRED');
      if (req.method !== 'GET') check(req, s);
      return edit(db, req, s.member);
    });
    res.status(result.status).json(result.body);
  },
);
