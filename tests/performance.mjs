import { mockMap } from './map-tiles.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const s2 = {
  category: 'coffee',
  averageBillMaxMinor: 20000,
  origin: { lat: 50.25, lng: 28.65 },
  radiusMeters: 1000,
};
const timings = [];
for (let i = 0; i <= 20; i++) {
  const start = performance.now();
  const r = await fetch(host + '/api/places/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(s2),
  });
  assert.equal((await r.json()).data.length, 1);
  if (i) timings.push(Math.round(performance.now() - start));
}
timings.sort((a, b) => a - b);
console.log('S2 HTTP p95 and worst in ms', timings[18], timings[19]);
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  await mockMap(p);
  p.setDefaultTimeout(15000);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Network.enable');
  const cold = [],
    warm = [];
  for (const run of [cold, warm]) {
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: run === cold });
    for (let i = 0; i < 5; i++) {
      if (p.url().startsWith(host))
        await p.evaluate(() => sessionStorage.removeItem('fynway.quick.shown'));
      await p.goto(host, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.next-step');
      run.push(await p.evaluate(() => Math.round(performance.now())));
    }
    run.sort((a, b) => a - b);
    console.log(
      run === cold ? 'Cold' : 'Warm',
      'home to visible button median and worst ms',
      run[2],
      run[4],
    );
  }
  await p.evaluate(() => document.fonts.ready);
  await p.locator('[data-category=coffee]').tap();
  await p.click('.next-step');
  await p.locator('.range-line input').last().press('Home');
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await p.click('.next-step');
  await p.locator('.radar').press('Home');
  for (let i = 0; i < 2; i++) await p.keyboard.press('ArrowRight');
  await p.click('.point');
  await p.context().setGeolocation({ latitude: 50.25, longitude: 28.65 });
  await p.context().grantPermissions(['geolocation']);
  await p.click('.gps-request');
  await p.waitForSelector('dialog', { state: 'hidden' });
  await p.evaluate(() => {
    document.addEventListener(
      'click',
      (e) => {
        if (e.target.closest('.submit')) window.start = performance.now();
      },
      true,
    );
    new MutationObserver(() => {
      for (const [key, selector] of Object.entries({
        list: '.tab-list',
        row: '.row',
        pin: '.marker button',
      })) {
        if (
          document.querySelector(selector) &&
          window[key + 'Time'] === undefined
        )
          window[key + 'Time'] = Math.round(performance.now() - window.start);
      }
    }).observe(document.body, { subtree: true, childList: true });
  });
  for (let i = 0; i < 10; i++) {
    if (i) {
      await p.click('.next-step');
      await p.click('.next-step');
    }
    await p.click('.submit');
    await p.waitForSelector('.marker button');
    await p.waitForSelector('.parting', { state: 'detached' });
    if (!i)
      console.log(
        'S2 click to list action, first row DOM and local marker DOM in ms',
        await p.evaluate(() => [
          window.listTime,
          window.rowTime,
          window.pinTime,
        ]),
      );
    assert.equal(await p.locator('.renderer canvas').count(), 1);
    assert.equal(await p.locator('.catalog .row').count(), 1);
    await p.click('.go-home');
    await p.waitForSelector('.next-step');
    assert.equal(await p.locator('.renderer canvas,.parting').count(), 0);
  }
  console.log('10 cycles completed with one canvas and cleanup');
} finally {
  await b.close();
}
