import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { mockMap, vectorTile } from './map-tiles.mjs';
import { chromium } from 'playwright';
const host = 'http://127.0.0.1:43954';
const node = process.execPath;
let child;
const folder = 'apps/client/dist/assets/';
for (const file of readdirSync(folder).filter((f) => f.endsWith('.js'))) {
  assert(
    !/PRIVATE fixture|PRIVATE F5|PRIVATE чернетка|PGPASSFILE|PGPASSWORD|team_session|BEGIN PRIVATE KEY|fixture-1/.test(
      readFileSync(folder + file, 'utf8'),
    ),
    file,
  );
}
const logs = [];
async function start(overrides = {}) {
  const then = performance.now();
  child = spawn(node, ['--env-file=.env', 'scripts/serve.mjs'], {
    windowsHide: true,
    env: { ...process.env, SITE_PORT: '43954', ...overrides },
  });
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', (chunk) => logs.push(chunk.toString()));
  await once(child.stdout, 'data', { signal: AbortSignal.timeout(7000) });
  const ready = await fetch(host + '/api/ready');
  assert.equal(ready.status, 200);
  console.log('Start to ready in ms', Math.round(performance.now() - then));
}
async function stop() {
  if (child && child.exitCode === null) {
    child.kill();
    await once(child, 'exit');
  }
}
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
try {
  await start();
  for (const path of [
    '/',
    '/explore',
    '/places/00000000-0000-4000-8000-000000000001/menu',
    '/team/places/new',
  ]) {
    const r = await fetch(host + path);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.match(
      r.headers.get('content-security-policy'),
      /frame-ancestors 'none'/,
    );
  }
  for (const path of [
    '/api/unknown',
    '/assets/missing.js',
    '/missing.webp',
    '/.env',
    '/positron.json',
  ]) {
    const r = await fetch(host + path);
    assert.equal(r.status, 404);
    assert.match(r.headers.get('content-type'), /json/);
  }
  assert.equal(
    (await fetch(host + '/api/team/places', { method: 'POST' })).status,
    401,
  );
  const auth = await fetch(host + '/api/team/session');
  assert.match(auth.headers.get('set-cookie'), /HttpOnly.*SameSite=Lax/);
  assert.equal(auth.headers.get('cache-control'), 'no-store');
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  await mockMap(p);
  const requests = [];
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 170));
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => requests.push(r.url()));
  await p.goto(host);
  await p.waitForSelector('.next-step');
  assert(
    !requests.some(
      (url) => url.includes('VectorMap') || url.includes('/Team-'),
    ),
  );
  assert(!requests.some((url) => vectorTile.test(url)));
  const tile = p.waitForResponse(/\/assets\/zhytomyr-[\w-]+\.bin$/, {
    timeout: 12000,
  });
  for (let i = 0; i < 3; i++) await p.click('.skip-step');
  await p.waitForSelector(
    '.maplibregl-ctrl-attrib a[href="https://www.openstreetmap.org/copyright"]',
  );
  assert.equal((await tile).status(), 206);
  assert.match((await tile).headers()['content-range'], /^bytes \d+-\d+\//);
  assert(!requests.some((url) => vectorTile.test(url)));
  await p.waitForSelector('.marker button', { timeout: 12000 });
  assert(requests.some((url) => url.includes('maplibre-gl-worker')));
  assert(
    !requests.some(
      (url) =>
        !url.startsWith(host + '/') &&
        !url.startsWith('blob:') &&
        !vectorTile.test(url),
    ),
  );
  await p.reload();
  await p.waitForSelector('.marker button', { timeout: 12000 });
  assert.deepEqual(errors, []);
  await stop();
  await start({ FYNWAY_GUEST_ACCOUNTS: '0' });
  assert.equal((await fetch(host + '/api/me/status')).status, 404);
  assert.equal((await fetch(host + '/api/team/session')).status, 200);
  await p.goto(host + '/saved');
  await p.waitForSelector('.saved-empty');
  await p.waitForSelector('.guest-bar', { state: 'detached' });
  await p.click('.saved-empty .primary');
  await p.waitForSelector('.saved-link');
  const r = await fetch(host + '/api/places/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'coffee',
      origin: { lat: 50.25, lng: 28.65 },
      radiusMeters: 1000,
      averageBillMaxMinor: 20000,
    }),
  });
  assert.equal((await r.json()).data.length, 1);
  assert(
    !/50\.25|28\.65|csrfToken|password|PRIVATE|cookie/i.test(logs.join('')),
  );
  console.log(
    'Production CSP, worker, SPA, cookie, anonymous denial, restart and logs passed',
  );
} finally {
  await stop();
  await b.close();
}
