import { readFileSync } from 'node:fs';
import pg, { type PoolClient } from 'pg';
import { mode as modeType } from '@underlocal/contracts/fynway';
export const mode = modeType.parse(process.env.FYNWAY_MODE ?? 'demo');
export const countersEnabled =
  mode === 'demo' &&
  process.env.FYNWAY_COUNTERS === '1' &&
  process.env.PGHOST === '127.0.0.1' &&
  !!process.env.PGDATABASE?.startsWith('fynway_demo') &&
  !process.env.FYNWAY_SPRINT_HOST;
// URL-based connections are restricted to the hosted web process. Local
// migrations and imports must always use the configured local role and database.
function hostedConnection(): pg.PoolConfig | undefined {
  const source = process.env.DATABASE_URL;
  if (
    process.env.RENDER !== 'true' ||
    process.env.SERVE_CLIENT !== '1' ||
    !source
  )
    return;
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    throw Error('Invalid PostgreSQL configuration');
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !url.password ||
    decodeURIComponent(url.username) !== 'fynway_app' ||
    url.pathname.length < 2
  )
    throw Error('Provide the application PostgreSQL role and database');
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user: 'fynway_app',
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ssl: { rejectUnauthorized: true },
  };
}
export const pool = new pg.Pool({
  password: process.env.PGPASSFILE
    ? () =>
        readFileSync(process.env.PGPASSFILE!, 'utf8').trim().split(':').at(-1)!
    : process.env.PGPASSWORD,
  ...hostedConnection(),
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000,
  max: 8,
});
pool.on('error', () => console.error('Database connection unavailable'));
export class Fault extends Error {
  status: number;
  code: string;
  fields?: { path: string; code: string }[];
  constructor(
    status: number,
    code: string,
    fields?: { path: string; code: string }[],
  ) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export async function atomic<T>(
  fn: (db: PoolClient, version: string) => Promise<T>,
  readOnly = false,
) {
  const db = await pool.connect().catch(() => {
    throw new Fault(503, 'UNAVAILABLE');
  });
  try {
    await db.query(
      readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN',
    );
    if (countersEnabled) await db.query("SET LOCAL fynway.counters = 'on'");
    // The optional rehearsal uses the restricted app role. Owner connections
    // bypass PostgreSQL row policies and are reserved for operator commands.
    const catalog = await db.query(
      mode === 'demo'
        ? `SELECT version FROM catalogue WHERE mode=$1 AND
         (to_regclass('food_counter') IS NULL OR (current_user='fynway_app' AND row_security_active('place')))
          AND (NOT $2 OR to_regclass('food_counter') IS NOT NULL)`
        : 'SELECT version FROM catalogue WHERE mode=$1',
      mode === 'demo' ? [mode, countersEnabled] : [mode],
    );
    if (!catalog.rowCount) throw new Fault(503, 'UNAVAILABLE');
    const result = await fn(db, catalog.rows[0].version);
    await db.query('COMMIT');
    return result;
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    if (e instanceof Fault) throw e;
    throw new Fault(503, 'UNAVAILABLE');
  } finally {
    db.release();
  }
}
