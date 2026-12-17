import { codeLength, minPasswordLength } from '@underlocal/contracts';
import type { RequestHandler, Response } from 'express';
import { SignJWT } from 'jose';
import { db } from '../db.ts';
import {
  checkCode,
  findChallenge,
  sendCode,
  TooSoon,
  type Purpose,
} from '../emailCodes.ts';
import { hashPassword, verifyPassword } from '../password.ts';

const secret = new TextEncoder().encode(process.env.JWT_SECRET);
if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 bytes');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sendOrRefuse(
  res: Response,
  status: number,
  ...args: Parameters<typeof sendCode>
) {
  try {
    const challenge = await sendCode(...args);
    return res.status(status).set('Cache-Control', 'no-store').json(challenge);
  } catch (error) {
    if (error instanceof TooSoon) {
      return res
        .status(429)
        .json({ error: 'Too many requests', resendIn: error.resendIn });
    }
    console.error(error);
    return res.status(502).json({ error: 'Could not send email' });
  }
}

/** Реєстрація: створює обліковий запис і надсилає код підтвердження. */
export const register: RequestHandler = async (req, res) => {
  const { email: rawEmail, password } = req.body ?? {};
  const email =
    typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!emailPattern.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'Invalid email' });
  }
  if (
    typeof password !== 'string' ||
    password.length < minPasswordLength ||
    password.length > 200
  ) {
    return res.status(400).json({ error: 'Password too short' });
  }
  const { rows } = await db.query<{ id: number; verified: boolean }>(
    `SELECT id, email_verified_at IS NOT NULL AS verified FROM users WHERE email = $1`,
    [email],
  );
  let userId = rows[0]?.id;
  if (rows[0]?.verified) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  const hash = await hashPassword(password);
  if (userId) {
    // Пошту ще не підтвердили: дозволяємо почати реєстрацію заново.
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
      userId,
      hash,
    ]);
  } else {
    const inserted = await db.query<{ id: number }>(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [email, hash],
    );
    userId = inserted.rows[0]?.id;
    if (!userId) {
      return res.status(409).json({ error: 'Email already registered' });
    }
  }
  return sendOrRefuse(res, 201, userId, email, 'signup');
};

/** Вхід: пароль правильний, тож надсилаємо код на пошту. Токен видає verify. */
export const login: RequestHandler = async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const normalized = email.trim().toLowerCase();
  const { rows } = await db.query(
    `SELECT id, password_hash, email_verified_at IS NOT NULL AS verified
       FROM users WHERE email = $1`,
    [normalized],
  );
  const user = rows[0];
  if (!(await verifyPassword(password, user?.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const purpose: Purpose = user.verified ? 'login' : 'signup';
  return sendOrRefuse(res, 200, user.id, normalized, purpose);
};

/** Перевірка коду з листа. Правильний код дає токен сесії. */
export const verifyCode: RequestHandler = async (req, res) => {
  const { challengeId, code } = req.body ?? {};
  if (typeof challengeId !== 'string' || !uuid.test(challengeId)) {
    return res.status(410).json({ error: 'Code expired' });
  }
  if (
    typeof code !== 'string' ||
    !new RegExp(`^\\d{${codeLength}}$`).test(code)
  ) {
    return res.status(400).json({ error: 'Invalid code' });
  }
  const result = await checkCode(challengeId, code);
  if (!result.ok) {
    if (result.reason === 'wrong') {
      return res
        .status(400)
        .json({ error: 'Invalid code', attemptsLeft: result.attemptsLeft });
    }
    return result.reason === 'locked'
      ? res.status(429).json({ error: 'Too many attempts' })
      : res.status(410).json({ error: 'Code expired' });
  }
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(result.userId))
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(secret);
  return res.set('Cache-Control', 'no-store').json({ token });
};

/** Новий код на ту саму пошту, не частіше ніж раз на хвилину. */
export const resendCode: RequestHandler = async (req, res) => {
  const { challengeId } = req.body ?? {};
  if (typeof challengeId !== 'string' || !uuid.test(challengeId)) {
    return res.status(410).json({ error: 'Code expired' });
  }
  const challenge = await findChallenge(challengeId);
  if (!challenge) return res.status(410).json({ error: 'Code expired' });
  return sendOrRefuse(
    res,
    200,
    challenge.user_id,
    challenge.email,
    challenge.purpose,
    challengeId,
  );
};
