import { db } from './db.ts';
import { hashPassword } from './password.ts';
import { venues } from './venues.ts';

const email = process.env.DEMO_EMAIL?.trim().toLowerCase();
const password = process.env.DEMO_PASSWORD;
if (!email || !password) throw new Error('Set DEMO_EMAIL and DEMO_PASSWORD');

const client = await db.connect();
try {
  await client.query('BEGIN');
  await client.query(
    `INSERT INTO users (email, password_hash, email_verified_at) VALUES ($1, $2, now())
     ON CONFLICT (email) DO UPDATE SET password_hash = excluded.password_hash,
       email_verified_at = coalesce(users.email_verified_at, now())`,
    [email, await hashPassword(password)],
  );
  for (const venue of venues) {
    await client.query(
      `INSERT INTO venues (slug, name, address, tags, check_min, check_max, menu_url, latitude, longitude)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (slug) DO UPDATE SET
         name = excluded.name, address = excluded.address, tags = excluded.tags,
         check_min = excluded.check_min, check_max = excluded.check_max,
         menu_url = excluded.menu_url, latitude = excluded.latitude, longitude = excluded.longitude`,
      [
        venue.slug,
        venue.name,
        venue.address,
        venue.tags,
        venue.checkMin,
        venue.checkMax,
        venue.menuUrl,
        venue.latitude,
        venue.longitude,
      ],
    );
  }
  await client.query('COMMIT');
  console.log('Seeded demo user and %d venues', venues.length);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await db.end();
}
