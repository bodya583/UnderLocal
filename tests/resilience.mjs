import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const name = 'fynway_empty_' + Date.now();
const make = (filename) => {
  const settings = parseEnv(readFileSync(filename, 'utf8'));
  assert.equal(settings.PGHOST, '127.0.0.1');
  assert.equal(settings.PGPORT, '54439');
  return {
    ...process.env,
    ...settings,
    FYNWAY_MODE: 'live',
    PGDATABASE: name,
    PORT: '43952',
  };
};
execFileSync('docker', [
  'exec',
  'fynway-demo-pg17',
  'createdb',
  '-U',
  'postgres',
  '-O',
  'fynway_owner',
  name,
]);
const opts = { env: make('.env.migrate') };
execFileSync(
  process.execPath,
  ['apps/server/dist/operator.js', 'migrate'],
  opts,
);
assert.equal(
  spawnSync(process.execPath, ['apps/server/dist/operator.js', 'seed'], opts)
    .status,
  1,
);
async function probe(env, status) {
  const child = spawn(process.execPath, ['apps/server/dist/index.js'], {
    env,
    windowsHide: true,
  });
  try {
    await once(child.stdout, 'data', { signal: AbortSignal.timeout(8000) });
    const base = 'http://127.0.0.1:43952/api/';
    assert.equal((await fetch(base + 'health')).status, 200);
    assert.equal((await fetch(base + 'ready')).status, status);
    const r = await fetch(base + 'places/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(r.status, status);
    if (status === 200) assert.deepEqual((await r.json()).data, []);
  } finally {
    child.kill();
    await once(child, 'exit');
  }
}
await probe(make('.env'), 200);
await probe({ ...make('.env'), PGPORT: '1' }, 503);
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(12000);
  let index = 0;
  const sample = await (
    await p.request.post(host + '/api/places/search', { data: {} })
  ).json();
  await p.route('**/places/search', async (route) => {
    const page = route.request().postDataJSON().page;
    index++;
    const version = index === 1 ? 'first' : 'next';
    await route.fulfill({
      json: {
        data: sample.data.slice(index - 1, index),
        meta: {
          ...sample.meta,
          page,
          pageSize: 1,
          total: 2,
          hasMore: page === 1,
          catalogVersion: version,
        },
      },
    });
  });
  await p.addInitScript(() =>
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_, err) => err({ code: 3 }) },
    }),
  );
  await p.goto(host + '/explore?view=list');
  await p.waitForSelector('[data-place$="001"]');
  await p.click('.paging button');
  await p.waitForSelector('[data-place$="003"]');
  assert.equal(index, 3);
  assert.equal(await p.locator('.row').count(), 1);
  await p.click('.map-filters');
  if (!(await p.locator('dialog .point').isVisible()))
    await p.click('.range-fold summary');
  await p.click('dialog .point');
  await p.click('dialog .primary');
  await p.waitForSelector('.warn');
  assert.match(await p.locator('.warn').innerText(), /Час/);
  console.log(
    'Isolated empty live, demo rejection, DB outage, mixed page rejection and GPS timeout passed',
  );
} finally {
  await b.close();
}
