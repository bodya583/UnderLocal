import { mockMap } from './map-tiles.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
try {
  const p = await b.newPage({
    viewport: { width: 1360, height: 870 },
    reducedMotion: 'reduce',
  });
  await mockMap(p);
  p.setDefaultTimeout(12000);
  const queries = [];
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => {
    if (r.url().endsWith('/places/search')) queries.push(r.postDataJSON());
  });
  await p.goto(host);
  await p.click('.skip-step');
  await p.click('.skip-step');
  await p.locator('.submit').dblclick();
  await p.click('.tab-list');
  await p.waitForSelector('.rows .row');
  await p.waitForSelector('.marker button');
  assert.equal(queries.length, 1);
  const ids = await p
    .locator('[data-place]')
    .evaluateAll((els) => els.map((el) => el.dataset.place).sort());
  const pins = await p
    .locator('[data-places]')
    .evaluateAll((els) =>
      els.flatMap((el) => el.dataset.places.split(',')).sort(),
    );
  assert.equal(ids.length, 5);
  assert.deepEqual(ids, pins);
  await p.locator('[data-places*="000000000001"]').click();
  await p.waitForSelector('dialog [data-place$="006"]');
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog', { state: 'hidden' });
  await p.click('.tab-map');
  await p.click('.zoom button:first-child');
  await p.click('.tab-list');
  assert.equal(await p.locator('.tab-table').count(), 0);
  await p.locator('.row').first().click();
  await p.click('.compare-start');
  await p.locator('.pick-place').first().click();
  await p.click('.pick .primary');
  await p.waitForSelector('tbody tr:nth-child(2)');
  assert.equal(await p.locator('tbody tr').count(), 2);
  await p.reload();
  await p.waitForSelector('tbody tr:nth-child(2)');
  assert.equal(await p.locator('tbody tr').count(), 2);
  await p.click('dialog .panel-bar button:last-child');
  await p.waitForSelector('dialog', { state: 'hidden' });
  await p.click('.tab-map');
  await p.waitForSelector('.marker button');
  assert.equal(await p.locator('.renderer canvas').count(), 1);
  await p.route('**/places/search', async (route) => {
    if (route.request().postDataJSON().q === 'зерно')
      await new Promise((resolve) => setTimeout(resolve, 680));
    await route.continue().catch(() => {});
  });
  await p.click('.tab-list');
  await p.fill('.search input', 'зерно');
  await p.waitForTimeout(300);
  await p.fill('.search input', 'Тісто');
  await p.waitForSelector('.row[data-place$="004"]');
  await p.waitForTimeout(700);
  assert.equal(await p.locator('.row').count(), 1);
  assert.doesNotMatch(p.url(), /Тісто|%D0/);
  assert.deepEqual(errors, []);
  await p.addInitScript(() => {
    const fn = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (k, ...args) {
      return k.startsWith('webgl') ? null : fn.call(this, k, ...args);
    };
  });
  await p.reload();
  await p.waitForSelector('.mapbox .message');
  await p.waitForSelector('.row');
  console.log(
    'One search, synchronized IDs, grouped selection, map lifecycle, stale response and WebGL fallback passed',
  );
} finally {
  await b.close();
}
