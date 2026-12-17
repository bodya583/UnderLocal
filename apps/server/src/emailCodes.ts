import type { EmailChallenge } from '@underlocal/contracts';
import { codeLength } from '@underlocal/contracts';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { db } from './db.ts';
import { mailer } from './mail/index.ts';
import { codeEmail } from './mail/codeEmail.ts';

export type Purpose = 'signup' | 'login';

const ttlMinutes = 10;
const resendSeconds = 60;
export const maxAttempts = 5;

const pepper = process.env.JWT_SECRET ?? '';
const hashCode = (challengeId: string, code: string) =>
  createHmac('sha256', pepper)
    .update(challengeId + ':' + code)
    .digest('hex');

const newCode = () =>
  String(randomInt(0, 10 ** codeLength)).padStart(codeLength, '0');

export class TooSoon extends Error {
  resendIn: number;
  constructor(resendIn: number) {
    super('Too soon');
    this.resendIn = resendIn;
  }
}

/** Створює новий код (або оновлює наявний виклик) і надсилає його листом. */
export async function sendCode(
  userId: number,
  email: string,
  purpose: Purpose,
  challengeId?: string,
): Promise<EmailChallenge> {
  const { rows: recent } = await db.query<{ wait: number }>(
    `SELECT ceil(extract(epoch FROM sent_at + make_interval(secs => $2) - now()))::int AS wait
       FROM email_codes
      WHERE user_id = $1 AND used_at IS NULL AND sent_at > now() - make_interval(secs => $2)
      ORDER BY sent_at DESC LIMIT 1`,
    [userId, resendSeconds],
  );
  if (recent[0]) throw new TooSoon(Math.max(1, recent[0].wait));

  const code = newCode();
  let id = challengeId;
  if (id) {
    const { rowCount } = await db.query(
      `UPDATE email_codes SET code_hash = $2, attempts = 0, sent_at = now(),
              expires_at = now() + make_interval(mins => $3)
        WHERE id = $1 AND used_at IS NULL`,
      [id, hashCode(id, code), ttlMinutes],
    );
    if (!rowCount) throw new Error('Challenge is gone');
  } else {
    // Старі невикористані коди цього користувача більше не діють.
    await db.query(
      'UPDATE email_codes SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
      [userId],
    );
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO email_codes (user_id, purpose, code_hash, expires_at)
       VALUES ($1, $2, '', now() + make_interval(mins => $3)) RETURNING id`,
      [userId, purpose, ttlMinutes],
    );
    id = rows[0].id;
    await db.query('UPDATE email_codes SET code_hash = $2 WHERE id = $1', [
      id,
      hashCode(id, code),
    ]);
  }
  await mailer.send(codeEmail(email, code, purpose, ttlMinutes));
  return { challengeId: id, email, resendIn: resendSeconds };
}

export type CheckResult =
  | { ok: true; userId: number }
  | { ok: false; reason: 'expired' | 'locked' }
  | { ok: false; reason: 'wrong'; attemptsLeft: number };

/** Перевіряє код. Кожна спроба рахується, після maxAttempts код блокується. */
export async function checkCode(
  challengeId: string,
  code: string,
): Promise<CheckResult> {
  const { rows } = await db.query<{
    user_id: number;
    code_hash: string;
    attempts: number;
  }>(
    `UPDATE email_codes SET attempts = attempts + 1
      WHERE id = $1 AND used_at IS NULL AND expires_at > now() AND attempts < $2
      RETURNING user_id, code_hash, attempts`,
    [challengeId, maxAttempts],
  );
  const row = rows[0];
  if (!row) {
    const { rows: left } = await db.query(
      `SELECT 1 FROM email_codes
        WHERE id = $1 AND used_at IS NULL AND expires_at > now()`,
      [challengeId],
    );
    return { ok: false, reason: left[0] ? 'locked' : 'expired' };
  }
  const expected = Buffer.from(row.code_hash, 'hex');
  const actual = Buffer.from(hashCode(challengeId, code), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return {
      ok: false,
      reason: 'wrong',
      attemptsLeft: maxAttempts - row.attempts,
    };
  }
  const { rowCount } = await db.query(
    'UPDATE email_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL',
    [challengeId],
  );
  if (!rowCount) return { ok: false, reason: 'expired' };
  await db.query(
    'UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1',
    [row.user_id],
  );
  return { ok: true, userId: row.user_id };
}

/** Дані виклику для повторного надсилання. */
export async function findChallenge(challengeId: string) {
  const { rows } = await db.query<{
    user_id: number;
    purpose: Purpose;
    email: string;
  }>(
    `SELECT c.user_id, c.purpose, u.email FROM email_codes c
       JOIN users u ON u.id = c.user_id
      WHERE c.id = $1 AND c.used_at IS NULL`,
    [challengeId],
  );
  return rows[0];
}
