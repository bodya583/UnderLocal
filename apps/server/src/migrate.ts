import { readFile } from 'node:fs/promises';
import { db } from './db.ts';

try {
  const migration = new URL(
    '../migrations/001_users_venues.sql',
    import.meta.url,
  );
  await db.query(await readFile(migration, 'utf8'));
} finally {
  await db.end();
}
