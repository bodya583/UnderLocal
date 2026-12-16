import type { RequestHandler } from 'express';
import { SignJWT } from 'jose';
import { db } from '../db.ts';
import { verifyPassword } from '../password.ts';

const secret = new TextEncoder().encode(process.env.JWT_SECRET);
if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 bytes');

export const login: RequestHandler = async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const { rows } = await db.query(
    'SELECT id, password_hash FROM users WHERE email = $1',
    [email.trim().toLowerCase()],
  );
  const user = rows[0];
  if (!(await verifyPassword(password, user?.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(secret);
  return res.set('Cache-Control', 'no-store').json({ token });
};
