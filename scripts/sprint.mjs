// Dedicated temporary Wi-Fi preview. Never run against the normal app database.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { networkInterfaces, homedir } from 'node:os';
import { join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
const db = 'fynway_demo_sprint1',
  container = 'fynway-demo-pg17';
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter(
    (a) =>
      a &&
      !a.internal &&
      a.family === 'IPv4' &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
  )
  .map((a) => a.address);
const https = process.argv.includes('--https');
const ip =
  process.argv.slice(2).find((arg) => arg !== '--https') ?? addresses[0];
if (!ip || !addresses.includes(ip))
  throw Error('Choose a local Wi-Fi address: pnpm sprint <ip>');
const origin = https ? 'https://' + ip + ':4175' : 'http://' + ip + ':4174';
const settings = (file) => {
  const v = parseEnv(readFileSync(file, 'utf8'));
  if (
    v.PGHOST !== '127.0.0.1' ||
    v.PGPORT !== '54439' ||
    v.FYNWAY_MODE !== 'demo'
  )
    throw Error('Use the local demo database settings');
  return { ...v, PGDATABASE: db };
};
const admin = settings('.env.migrate'),
  app = settings('.env');
function docker(...args) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
}
const sql = (q) =>
  docker(
    'exec',
    container,
    'psql',
    '-U',
    'postgres',
    '-At',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    q,
  );
if (docker('inspect', '-f', '{{.State.Running}}', container) !== 'true')
  docker('start', container);
for (let i = 0; i < 30; i++) {
  try {
    docker('exec', container, 'pg_isready', '-U', 'postgres');
    break;
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
if (!sql("SELECT 1 FROM pg_database WHERE datname='fynway_demo_sprint1'")) {
  docker(
    'exec',
    container,
    'createdb',
    '-U',
    'postgres',
    '-O',
    'fynway_owner',
    db,
  );
  sql(
    'REVOKE ALL ON DATABASE fynway_demo_sprint1 FROM PUBLIC; GRANT CONNECT ON DATABASE fynway_demo_sprint1 TO fynway_app',
  );
}
for (const op of ['migrate', 'showcase'])
  execFileSync(process.execPath, ['apps/server/dist/operator.js', op], {
    stdio: 'inherit',
    env: { ...process.env, ...admin },
  });
Object.assign(process.env, app);
const { pool } = await import('../apps/server/dist/db.js');
const require = createRequire(
  new URL('../apps/server/package.json', import.meta.url),
);
const argon = require('argon2');
const folder = join(process.env.LOCALAPPDATA || homedir(), 'Fynway');
const access = join(folder, 'Sprint1.txt');
const login = 'sprint1';
try {
  const existing = await pool.query('SELECT 1 FROM guest_user WHERE login=$1', [
    login,
  ]);
  if (!existing.rowCount) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const password = randomBytes(12).toString('base64url');
    writeFileSync(access, login + '\n' + password + '\n', {
      flag: 'wx',
      mode: 0o600,
    });
    await pool.query('INSERT INTO guest_user(login,hash) VALUES($1,$2)', [
      login,
      await argon.hash(password, { type: argon.argon2id }),
    ]);
  }
  if (!existsSync(access)) throw Error('Local sample login file missing');
} catch (e) {
  await pool.end();
  throw e;
}
Object.assign(process.env, {
  FYNWAY_SPRINT_HOST: ip,
  APP_ORIGIN: origin,
  PORT: https ? '4175' : '4174',
  SERVE_CLIENT: '1',
  NODE_ENV: 'production',
  FYNWAY_GUEST_ACCOUNTS: '1',
  FYNWAY_AMENITIES: process.env.FYNWAY_AMENITIES ?? '1',
  FYNWAY_DISH_SEARCH: process.env.FYNWAY_DISH_SEARCH ?? '1',
});
console.log('Local Wi-Fi only. Use only the sample profile in ' + access);
await import('../apps/server/dist/index.js');
