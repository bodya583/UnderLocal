import express from 'express';
import { SignJWT } from 'jose';
import { db } from './db.ts';
import { verifyPassword } from './password.ts';

const app = express();
const port = Number(process.env.PORT ?? 3000);
const secret = new TextEncoder().encode(process.env.JWT_SECRET);
if (secret.length < 32) throw new Error('JWT_SECRET must be at least 32 bytes');
app.use(express.json({ limit: '16kb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/auth/login', async (req, res) => {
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
});

const selectVenues = `SELECT slug, name, address, tags, check_min AS "checkMin",
  check_max AS "checkMax", menu_url AS "menuUrl", latitude, longitude FROM venues`;

app.get('/venues', async (_req, res) => {
  const { rows } = await db.query(selectVenues + ' ORDER BY slug');
  res.json(rows);
});

app.get('/venues/:slug', async (req, res) => {
  const { rows } = await db.query(selectVenues + ' WHERE slug = $1', [
    req.params.slug,
  ]);
  if (!rows.length) return res.status(404).json({ error: 'Venue not found' });
  return res.json(rows[0]);
});

app.listen(port, () => {
  console.log(`API http://localhost:${port}`);
});
