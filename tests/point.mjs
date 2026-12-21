import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 820 } });
  p.setDefaultTimeout(5000);
  const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
  await p.addInitScript(() => {
    window.requests = 0;
    navigator.geolocation.getCurrentPosition = (_, deny) => {
      window.requests++;
      deny({ code: 1 });
    };
  });
  await p.goto(host + '/explore?radiusMeters=2750&lat=55&category=no');
  await p.waitForSelector('.pending-point');
  assert.equal(p.url(), host + '/explore?view=map&radiusMeters=2750');
  await p.click('.pending-point');
  await p.waitForSelector('.origin [role=alert]');
  assert.equal(await p.evaluate(() => window.requests), 1);
  assert.equal(await p.locator('[name=lat],[name=lng]').count(), 0);
  assert.equal(await p.locator('.origin .switch').count(), 0);
  await p.keyboard.press('Escape');
  await p.click('.open-settings');
  await p.click('.settings [lang=en]');
  await p.keyboard.press('Escape');
  await p.click('.pending-point');
  await p.click('.select-map');
  await p.waitForSelector('.choose-map .primary:enabled');
  await p
    .locator('.pick-surface canvas')
    .click({ position: { x: 145, y: 115 } });
  await p.click('.choose-map .primary');
  await p.waitForSelector('dialog', { state: 'hidden' });
  assert.doesNotMatch(
    await p.evaluate(() =>
      JSON.stringify([
        location.href,
        history.state,
        localStorage,
        sessionStorage,
      ]),
    ),
    /50\.25|28\.65/,
  );
  await p.reload();
  await p.waitForSelector('.pending-point');
  await p.click('.go-home');
  await p.waitForSelector('.next-step');
  console.log(
    'Pending radius, entry geolocation denial, manual pin, locale and point privacy passed',
  );
} finally {
  await b.close();
}
