import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 820 } });
  p.setDefaultTimeout(5000);
  const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
  await p.goto(host + '/explore?radiusMeters=2750&lat=55&category=no');
  await p.waitForSelector('.pending-point');
  assert.equal(p.url(), host + '/explore?view=map&radiusMeters=2750');
  await p.click('.pending-point');
  await p.fill('[name=lat]', '91');
  await p.fill('[name=lng]', '28,6521');
  await p.click('.coordinates button');
  await p.waitForSelector('.origin [role=alert]');
  await p.fill('[name=lat]', '50.253');
  await p.click('dialog [lang=en]');
  assert.equal(await p.inputValue('[name=lat]'), '50.253');
  await p.click('.coordinates button');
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
    /50\.253|6521/,
  );
  await p.reload();
  await p.waitForSelector('.pending-point');
  await p.click('.go-home');
  await p.waitForSelector('.submit');
  console.log(
    'Pending radius, manual validation, locale and point privacy passed',
  );
} finally {
  await b.close();
}
