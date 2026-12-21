import pg from 'pg';
import { postgresConfig } from './postgresConfig.ts';
import { migrate } from './migrate.ts';
import { addCityListings } from './localVenues.ts';

async function prepare() {
  if (
    process.env.RENDER === 'true' ||
    process.env.SERVE_CLIENT === '1' ||
    (process.env.FYNWAY_MODE ?? 'demo') !== 'demo'
  )
    throw Error('Run from a separate operator session');
  const admin = postgresConfig(process.env.FYNWAY_MIGRATION_URL, 'owner');
  const app = postgresConfig(process.env.DATABASE_URL, 'app');
  if (
    admin.database !== 'fynway_preview' ||
    admin.database !== app.database ||
    admin.host !== app.host ||
    admin.port !== app.port ||
    admin.password === app.password ||
    app.password.length < 24 ||
    admin.host.includes('-pooler.')
  )
    throw Error('Use direct URLs for the dedicated preview database');
  const pool = new pg.Pool({ ...admin, max: 1 });
  const restricted = new pg.Pool({ ...app, max: 1 });
  try {
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await db.query("SET LOCAL lock_timeout='8s'");
      await db.query('SELECT pg_advisory_xact_lock(542392)');
      const result =
        await db.query(`SELECT current_database() AS db, current_user AS actor,
    to_regclass('public.migrations') IS NOT NULL AND to_regclass('public.catalogue') IS NOT NULL AS existing,
    EXISTS(SELECT FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p','v','m','f')) AS occupied`);
      const current = result.rows[0];
      if (
        current.db !== app.database ||
        current.actor !== admin.user ||
        (current.occupied && !current.existing)
      )
        throw Error('Unexpected target');
      if (
        current.existing &&
        !(await db.query("SELECT FROM catalogue WHERE mode='demo'")).rowCount
      )
        throw Error('Wrong mode');
      const role = await db.query(
        "SELECT oid FROM pg_roles WHERE rolname='fynway_app'",
      );
      if (!role.rowCount) {
        await db.query(
          'CREATE ROLE fynway_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD ' +
            pg.escapeLiteral(app.password),
        );
      } else {
        await restricted.query('SELECT 1');
      }
      const ok =
        await db.query(`SELECT 1 FROM pg_roles r WHERE rolname='fynway_app' AND rolcanlogin
      AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls OR rolreplication)
      AND NOT EXISTS(SELECT FROM pg_auth_members WHERE member=r.oid)
      AND NOT EXISTS(SELECT FROM pg_database WHERE datname=current_database() AND datdba=r.oid)
      AND NOT has_schema_privilege(r.oid,'public','CREATE')`);
      if (!ok.rowCount)
        throw Error('Application role requires restricted privileges');
      await db.query('GRANT CONNECT ON DATABASE fynway_preview TO fynway_app');
      await db.query('GRANT USAGE ON SCHEMA public TO fynway_app');
      await migrate(db, 'demo');
      const count = await addCityListings(db);
      await db.query('COMMIT');
      console.log('New listings:', count);
    } catch (e) {
      await db.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      db.release();
    }
    const ready = await restricted.query(
      "SELECT 1 FROM public_place WHERE current_user='fynway_app' AND (to_regclass('food_counter') IS NULL OR row_security_active('place')) LIMIT 1",
    );
    if (!ready.rowCount) throw Error('Application read check failed');
    console.log('Preview database ready');
  } finally {
    await Promise.all([pool.end(), restricted.end()]);
  }
}
prepare().catch((e) => {
  console.error(
    'Preview preparation failed:',
    /^[0-9A-Z_]+$/.test(e?.code ?? '')
      ? e.code
      : 'check database name, TLS, role and permissions',
  );
  process.exitCode = 1;
});
