import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
const live = process.argv[2] === 'init-live';
const name = live ? 'fynway-live-pg17' : 'fynway-demo-pg17';
const dbName = live ? 'fynway_live' : 'fynway_demo';
const config = live ? '.env.live' : '.env';
const folder = join(process.env.LOCALAPPDATA || homedir(), '.fynway');
const docker = (args, options = {}) =>
  execFileSync('docker', args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    ...options,
  })
    .toString()
    .trim();
const run = (...args) => docker(['exec', name, ...args]);
const admin = (db, sql) =>
  docker(
    [
      'exec',
      '-i',
      name,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      db,
    ],
    { input: sql },
  );
const secret = () => randomBytes(32).toString('hex');
if (process.argv[2] === 'restore-test') {
  const copy = 'rehearsal_' + Date.now();
  run(
    'pg_dump',
    '-U',
    'postgres',
    '-Fc',
    '--exclude-table-data=team_session',
    '--exclude-table-data=owner_session',
    '--exclude-table-data=guest_session',
    '-f',
    '/tmp/' + copy + '.dump',
    'fynway_demo',
  );
  run('createdb', '-U', 'postgres', copy);
  run(
    'pg_restore',
    '--exit-on-error',
    '-U',
    'postgres',
    '-d',
    copy,
    '/tmp/' + copy + '.dump',
  );
  const sql =
    'SELECT id, working, published,version FROM place ORDER BY id; SELECT count(*) FROM revision; SELECT count(*) FROM menu_item;';
  if (admin(copy, sql) !== admin('fynway_demo', sql))
    throw Error('Restore mismatch');
  console.log('Backup and restore verified', copy);
} else if (process.argv[2] === 'init' || live) {
  if (existsSync(config) || existsSync(config + '.migrate'))
    throw Error('Existing ' + config + ' configuration. No changes made.');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const port = live ? '54440' : '54439';
  const opts = { env: { ...process.env, POSTGRES_PASSWORD: secret() } };
  if (
    live &&
    docker(['volume', 'ls', '--format', '{{.Name}}'])
      .split(/\r?\n/)
      .includes('fynway-live-pg17-data')
  )
    throw Error(
      'Live volume already exists. Reuse the original container and configuration.',
    );
  docker(
    [
      'run',
      '-d',
      '--name',
      name,
      ...(live
        ? [
            '--mount',
            'type=volume,source=fynway-live-pg17-data,target=/var/lib/postgresql/data',
          ]
        : []),
      '-p',
      '127.0.0.1:' + port + ':5432',
      '-e',
      'POSTGRES_PASSWORD',
      'postgres:17-alpine',
      '-c',
      'log_statement=none',
      '-c',
      'log_min_error_statement=panic',
    ],
    opts,
  );
  for (let i = 0; ; i++) {
    try {
      run('pg_isready', '-h', '127.0.0.1', '-U', 'postgres');
      break;
    } catch {
      if (i === 60) throw Error('DB not ready');
      await wait(500);
    }
  }
  const owner = secret(),
    app = secret();
  admin(
    'postgres',
    `CREATE ROLE fynway_owner LOGIN PASSWORD '${owner}';
CREATE ROLE fynway_app LOGIN PASSWORD '${app}';
CREATE DATABASE ${dbName} OWNER fynway_owner;
REVOKE ALL ON DATABASE ${dbName} FROM public;
GRANT CONNECT ON DATABASE ${dbName} TO fynway_app;`,
  );
  for (const [role, password, file] of [
    ['fynway_owner', owner, config + '.migrate'],
    ['fynway_app', app, config],
  ]) {
    const pass = join(folder, role + '-' + Date.now() + '.conf');
    writeFileSync(
      pass,
      '127.0.0.1:' + port + ':' + dbName + ':' + role + ':' + password + '\n',
      { mode: 0o600, flag: 'wx' },
    );
    writeFileSync(
      file,
      `PGHOST=127.0.0.1
PGPORT=${port}
PGUSER=${role}
PGDATABASE=${dbName}
PGPASSFILE='${pass}'
FYNWAY_MODE=${live ? 'live' : 'demo'}
${live ? 'SITE_PORT=4180\n' : ''}`,
      { flag: 'wx' },
    );
  }
  console.log(
    live
      ? 'Private live database initialized. Run pnpm live:migrate.'
      : 'Local database initialized. Run db:migrate then db:seed explicitly.',
  );
} else throw Error('Use init, init-live or restore-test');
