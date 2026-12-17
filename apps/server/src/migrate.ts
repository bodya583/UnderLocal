import { readdir, readFile } from 'node:fs/promises';
import { db } from './db.ts';

// Міграції ідемпотентні (IF NOT EXISTS), тож запускаємо всі файли по черзі.
const dir = new URL('../migrations/', import.meta.url);
try {
  for (const file of (await readdir(dir))
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    await db.query(await readFile(new URL(file, dir), 'utf8'));
    console.log('Applied %s', file);
  }
} finally {
  await db.end();
}
