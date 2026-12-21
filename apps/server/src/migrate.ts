import { readFileSync, readdirSync } from 'node:fs';
import { categories } from '@underlocal/contracts/fynway';
import type { PoolClient } from 'pg';

export async function migrate(db: PoolClient, mode: 'demo' | 'live') {
  await db.query(
    'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  );
  const dir = new URL('../migrations/', import.meta.url);
  for (const name of readdirSync(dir)
    .filter((x) => /^\d+\.sql$/.test(x))
    .sort()) {
    if (
      (await db.query('SELECT 1 FROM migrations WHERE name=$1', [name]))
        .rowCount
    )
      continue;
    await db.query(readFileSync(new URL(name, dir), 'utf8'));
    if (name === '001.sql') {
      await db.query('INSERT INTO catalogue(mode) VALUES($1)', [mode]);
      for (const c of categories)
        await db.query('INSERT INTO category VALUES($1,$2,$3,$4)', [
          c.key,
          c.label,
          c.illustrationKey,
          c.order,
        ]);
    }
    await db.query('INSERT INTO migrations(name) VALUES($1)', [name]);
    console.log('Applied', name);
  }
  if (
    !(await db.query('SELECT 1 FROM catalogue WHERE mode=$1', [mode])).rowCount
  )
    throw Error('Mode mismatch');
}
