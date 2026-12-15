import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
const name = 'fynway-demo-pg17';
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
} else if (process.argv[2] === 'init') {
  if (existsSync('.env'))
    throw Error('Existing .env. Configure manually or use another checkout.');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const port = '54439';
  const opts = { env: { ...process.env, POSTGRES_PASSWORD: secret() } };
  docker(
    [
      'run',
      '-d',
      '--name',
      name,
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
CREATE DATABASE fynway_demo OWNER fynway_owner;
REVOKE ALL ON DATABASE fynway_demo FROM public;
GRANT CONNECT ON DATABASE fynway_demo TO fynway_app;`,
  );
  for (const [role, password, file] of [
    ['fynway_owner', owner, '.env.migrate'],
    ['fynway_app', app, '.env'],
  ]) {
    const pass = join(folder, role + '-' + Date.now() + '.conf');
    writeFileSync(
      pass,
      '127.0.0.1:' + port + ':fynway_demo:' + role + ':' + password + '\n',
      { mode: 0o600, flag: 'wx' },
    );
    writeFileSync(
      file,
      `PGHOST=127.0.0.1
PGPORT=${port}
PGUSER=${role}
PGDATABASE=fynway_demo
PGPASSFILE='${pass}'
FYNWAY_MODE=demo
`,
      { flag: 'wx' },
    );
  }
  console.log(
    'Local database initialized. Run db:migrate then db:seed explicitly.',
  );
} else throw Error('Use init or restore-test');
