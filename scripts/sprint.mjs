// Dedicated temporary Wi-Fi preview. Never run against the normal app database.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { networkInterfaces, homedir } from 'node:os';
import { join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
const profiles = process.argv.includes('--profiles');
const desktop = process.argv.includes('--desktop');
if (profiles && !desktop && !process.argv.includes('--https'))
  throw Error('Use --https for the mobile profile preview');
if (desktop && !profiles)
  throw Error('Desktop is only available for --profiles');
const db = profiles ? 'fynway_demo_mobile' : 'fynway_demo_sprint1',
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
const hasProfileCertificate = (address) =>
  existsSync(
    join(
      process.env.LOCALAPPDATA || homedir(),
      'Fynway',
      'mobile-' + address,
      'site.pem',
    ),
  );
const ip =
  process.argv.slice(2).find((arg) => !arg.startsWith('--')) ??
  (profiles ? addresses.find(hasProfileCertificate) : undefined) ??
  addresses[0];
if (!desktop && (!ip || !addresses.includes(ip)))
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
if (!sql("SELECT 1 FROM pg_database WHERE datname='" + db + "'")) {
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
    'REVOKE ALL ON DATABASE ' +
      db +
      ' FROM PUBLIC; GRANT CONNECT ON DATABASE ' +
      db +
      ' TO fynway_app',
  );
}
for (const op of [
  'migrate',
  'showcase',
  ...(profiles ? ['city-listings'] : []),
])
  execFileSync(process.execPath, ['apps/server/dist/operator.js', op], {
    stdio: 'inherit',
    env: { ...process.env, ...admin },
  });
Object.assign(process.env, app);
if (profiles) {
  Object.assign(process.env, {
    FYNWAY_LOCAL_MAIL: '0',
    FYNWAY_WINDOWS_GMAIL:
      process.platform === 'win32' && !process.env.RESEND_API_KEY ? '1' : '0',
    FYNWAY_GUEST_ACCOUNTS: '1',
    FYNWAY_REVIEWS: '1',
    FYNWAY_PROFILE: '1',
    FYNWAY_CITY_LISTINGS: '1',
    FYNWAY_CALENDAR: '1',
    FYNWAY_SUGGESTIONS: '1',
    FYNWAY_AMENITIES: '1',
    FYNWAY_DISH_SEARCH: '1',
    FYNWAY_PWA: '1',
    SERVE_CLIENT: '1',
    NODE_ENV: 'production',
    PORT: desktop ? '4180' : '4175',
    APP_ORIGIN: desktop ? 'http://127.0.0.1:4180' : origin,
  });
  if (desktop && ip && addresses.includes(ip) && hasProfileCertificate(ip))
    process.env.FYNWAY_PHONE_ORIGIN = 'https://' + ip + ':4175';
  else delete process.env.FYNWAY_PHONE_ORIGIN;
  if (!desktop) process.env.FYNWAY_SPRINT_HOST = ip;
  else delete process.env.FYNWAY_SPRINT_HOST;
  await import('../apps/server/dist/index.js');
} else {
  const { pool } = await import('../apps/server/dist/db.js');
  const require = createRequire(
    new URL('../apps/server/package.json', import.meta.url),
  );
  const argon = require('argon2');
  const folder = join(process.env.LOCALAPPDATA || homedir(), 'Fynway');
  const access = join(folder, 'Sprint1.txt');
  const login = 'sprint1';
  try {
    const existing = await pool.query(
      'SELECT 1 FROM guest_user WHERE login=$1',
      [login],
    );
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
}
