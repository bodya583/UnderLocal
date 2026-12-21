import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { X509Certificate } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { isIPv4 } from 'node:net';
import { mode, pool } from './db.ts';

// This process serves only an isolated, disposable guest catalogue. Other
// databases retain the normal HTTPS/loopback policy and never bind to a LAN.
export const sprintHost = process.env.FYNWAY_SPRINT_HOST;
export const sprintLogin = 'sprint1';
const secure = process.env.PORT === '4175';
// Separate TLS-only mobile preview. Never enable accounts on the shared Sprint 1 database.
export const mobileProfiles =
  !!sprintHost &&
  secure &&
  process.env.FYNWAY_PROFILE === '1' &&
  process.env.PGDATABASE === 'fynway_demo_mobile';
export function sprintTls() {
  if (!sprintHost || !secure) return;
  const folder = join(
    process.env.LOCALAPPDATA!,
    'Fynway',
    (mobileProfiles ? 'mobile-' : 'gps-') + sprintHost,
  );
  const cert = readFileSync(join(folder, 'site.pem'));
  const x = new X509Certificate(cert);
  if (!x.checkIP(sprintHost) || Date.parse(x.validTo) <= Date.now())
    throw Error('Renew the local preview certificate');
  return { cert, key: readFileSync(join(folder, 'site.key')) };
}
if (sprintHost) {
  const local = Object.values(networkInterfaces())
    .flat()
    .some((v) => v?.address === sprintHost && !v.internal);
  if (
    !isIPv4(sprintHost) ||
    !local ||
    !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(sprintHost) ||
    mode !== 'demo' ||
    process.env.PGHOST !== '127.0.0.1' ||
    (!mobileProfiles && process.env.PGDATABASE !== 'fynway_demo_sprint1') ||
    process.env.APP_ORIGIN !==
      (secure
        ? 'https://' + sprintHost + ':4175'
        : 'http://' + sprintHost + ':4174') ||
    (!secure && process.env.PORT !== '4174')
  )
    throw Error('Invalid Sprint 1 target');
  const valid = mobileProfiles
    ? await pool.query(
        "SELECT 1 FROM catalogue WHERE mode='demo' AND current_database()='fynway_demo_mobile' AND current_user='fynway_app' AND to_regclass('guest_preferences') IS NOT NULL",
      )
    : await pool.query(
        "SELECT 1 FROM catalogue WHERE mode='demo' AND current_database()='fynway_demo_sprint1' AND (SELECT count(*) FROM guest_user)=1 AND EXISTS(SELECT 1 FROM guest_user WHERE login=$1 AND active)",
        [sprintLogin],
      );
  if (!valid.rowCount)
    throw Error('Expected a dedicated demo database and one sample profile');
}
