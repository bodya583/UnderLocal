import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  channel: process.env.CHANNEL ?? 'chrome',
});
const issues = [];
async function start(width, height, blocked = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
  });
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:5173/'))
      issues.push(r.url().split('?')[0]);
  });
  page.setDefaultTimeout(5000);
  if (blocked)
    await page.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw Error('blocked');
        },
      }),
    );
  await page.goto('http://127.0.0.1:5173/prototype');
  await page.waitForSelector('.welcome');
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function fit(p) {
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const bad = await p.locator('button:visible').evaluateAll((items) =>
    items
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.left < -0.5 ||
          box.right > innerWidth + 0.5 ||
          box.width < 47.9 ||
          box.height < 47.9
        );
      })
      .map((el) => el.className + ' ' + el.innerText),
  );
  assert.deepEqual(bad, []);
}
async function testSizes() {
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1280, 800],
    [1440, 900],
  ]) {
    const p = await start(width, height);
    await p.getByRole('button', { name: 'Кава' }).tap();
    for (const language of ['English', 'Українська']) {
      await p.getByLabel(language).click();
      const current = language === 'English' ? 'Coffee' : 'Кава';
      assert.equal(
        await p
          .getByRole('button', { name: current })
          .getAttribute('aria-pressed'),
        'true',
      );
      await fit(p);
      await p.locator('.submit').click();
      await p.waitForSelector('.pin');
      await fit(p);
      await p.locator('.rail button').first().click();
      await fit(p);
      await p.goBack();
      await p.waitForSelector('.welcome');
    }
    console.log('V1', width, height);
    await p.close();
  }
}

async function touchRegression() {
  const p = await start(320, 568);
  const session = await p.context().newCDPSession(p);
  const send = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  const control = p.locator('.dial');
  await control.scrollIntoViewIfNeeded();
  const a = await control.boundingBox();
  const cx = a.x + a.width / 2,
    cy = a.y + a.width / 2;
  const startTouch = () => send('touchStart', cx, a.y + (a.width * 28) / 216);
  const radius = () => p.locator('.dial [role]').getAttribute('aria-valuetext');
  await startTouch();
  await send('touchMove', cx + 50, cy);
  await p.waitForTimeout(90);
  assert.equal(await radius(), '4,5 км');
  await send('touchCancel');
  await p.waitForTimeout(90);
  assert.equal(await radius(), 'Без обмежень');
  await startTouch();
  await send('touchMove', cx + 50, cy);
  await send('touchEnd');
  await p.waitForTimeout(90);
  assert.equal(await radius(), '4,5 км');
  const before = await p.evaluate(() => scrollY);
  await send('touchStart', cx, cy);
  for (let j = 1; j <= 6; j++) await send('touchMove', cx, cy + j * 12);
  await send('touchEnd');
  await p.waitForTimeout(200);
  assert((await p.evaluate(() => scrollY)) < before);
  assert.equal(await radius(), '4,5 км');
  await p.close();
  console.log('V2 touch arc, cancellation and scroll through centre');
}
async function runFlow() {
  const p = await start(390, 844);
  const $ = (s) => p.locator(s);
  const text = async (s, expected) =>
    assert.match(await $(s).innerText(), expected);
  const check = async (s) => p.waitForSelector(s);
  const back = async (s) => {
    await p.goBack();
    await check(s);
  };
  await $('.choices button').first().tap();
  const line = $('.line');
  const rect = await line.boundingBox();
  const { mouse, keyboard } = p;
  const x = rect.x + 14 + ((rect.width - 28) * 3) / 19,
    y = rect.y + 24;
  await mouse.move(rect.x + 15, y);
  await mouse.down();
  await mouse.move(x, y, { steps: 8 });
  await mouse.up();
  await text('.budget .amount', /200 грн/);
  await mouse.move(x, y);
  await mouse.down();
  await mouse.move(345, y);
  await keyboard.press('Escape');
  await mouse.up();
  await text('.budget .amount', /200 грн/);
  const arc = $('.dial [role]');
  const a = await arc.boundingBox();
  const ax = a.x + a.width / 2,
    ay = a.y + (a.width * 28) / 216;
  await mouse.click(ax, ay);
  await text('.dial', /2,75 км/);
  await arc.press('End');
  await text('.dial', /5 км/);
  await arc.press('Home');
  await arc.press('ArrowUp');
  await $('.distance .step').last().tap();
  await text('.dial', /1 км/);
  await mouse.move(ax, ay);
  await mouse.down();
  await mouse.move(ax + 150, ay);
  await keyboard.press('Escape');
  await mouse.up();
  await text('.dial', /1 км/);
  console.log('V2 pointer drag, keyboard, cancellation, step');
  await $('.submit').click();
  await check('dialog .notice');
  await $('dialog .primary').click();
  await check('.point:has-text("точка O")');
  const before = await p.evaluate(() => history.state.step);
  await $('.submit').dblclick();
  await check('.explore');
  assert.equal(await p.evaluate(() => history.state.step), before + 1);
  await back('.welcome');
  assert.equal(
    await p.evaluate(() => document.activeElement.dataset.return),
    'apply',
  );
  await text('.budget .amount', /200/);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await $('.submit').tap();
  await check('.pin');
  assert.equal(await $('.reveal').count(), 0);
  assert.equal(await $('.pin').count(), 1);
  assert.match(await $('.pin').getAttribute('data-places'), /001$/);
  console.log('V3 S2 single submission, Back, reduced motion');
  await $('.pin').tap();
  await $('dialog .actions .secondary').tap();
  await $('dialog .detail .primary').tap();
  await text('dialog .item', /123,45 грн/);
  await $('dialog').getByLabel('English').click();
  await text('dialog .item', /UAH 123.45/);
  await back('dialog .detail .primary');
  assert.equal(
    await p.evaluate(() => document.activeElement.dataset.return),
    'menu',
  );
  await back('dialog .actions');
  await back('.pin:focus');
  await $('.toolbar button').click();
  await $('dialog .budget .remove').click();
  await keyboard.press('Escape');
  await $('dialog').waitFor({ state: 'detached' });
  await back('.welcome');
  await text('.budget .amount', /200/);
  await $('.submit').click();
  await $('.toolbar button').click();
  await $('dialog .budget .remove').click();
  await $('dialog .submit').click();
  await check('.pin strong');
  const pins = (
    await $('.pin').evaluateAll((els) =>
      els.flatMap((el) => el.dataset.places.split(' ')),
    )
  ).sort();
  assert.deepEqual(
    pins.map((id) => id.slice(-1)),
    ['1', '2', '3', '6'],
  );
  await $('.pin:has(strong)').tap();
  assert.equal(await $('dialog .rows button').count(), 2);
  await $('dialog .rows button').first().click();
  await text('dialog .intro', /Test F1/);
  await back('.pin:focus');
  await $('.rail button').first().click();
  const rows = await $('.catalog [data-place]').evaluateAll((els) =>
    els.map((el) => el.dataset.place),
  );
  assert.deepEqual(
    rows.map((x) => x.slice(-1)),
    ['1', '6', '2', '3'],
  );
  assert.deepEqual([...rows].sort(), pins);
  console.log('V4 S3, list and map, overlap, menu, focused return');
  for (const [n, expected] of [
    [1, /123.45/],
    [2, /Prices may have changed/],
    [3, /Menu not added yet/],
    [6, /Menu photo/],
  ]) {
    await $('.catalog [data-place$="' + n + '"]').tap();
    await $('dialog .actions .primary').click();
    await check('dialog .detail,dialog .notice');
    await text('dialog', expected);
    await back('dialog .actions');
    await back('.catalog button:focus');
  }
  await $('.toolbar input').fill('xyz');
  await check('.message');
  await $('.message button').click();
  await check('.catalog button');
  async function scenario(name) {
    await $('.badge').click();
    await p.getByRole('button', { name, exact: true }).click();
    await $('dialog').waitFor({ state: 'detached' });
  }
  await scenario('Slow loading');
  await check('.skeleton');
  await check('.catalog button');
  await scenario('Search error');
  await text('h1', /Could not load/);
  await $('.message button').click();
  await $('.rail button').first().click();
  await scenario('Map failure');
  await $('.mapbox .primary').click();
  await check('.catalog button');
  await scenario('Long label');
  await fit(p);
  await scenario('Location denied');
  await $('.rail button').nth(1).click();
  await check('dialog .warn');
  await $('dialog .primary').click();
  await p.waitForFunction(() => !document.querySelector('dialog'));
  assert.doesNotMatch(
    await p.evaluate(() =>
      JSON.stringify([location.href, history.state, localStorage]),
    ),
    /50\.25|28\.65|xyz/,
  );
  await p.reload();
  await check('.welcome');
  assert.equal(await $('html').getAttribute('lang'), 'en');
  console.log(
    'V5 delayed, failed, empty, offline map, denied, menu states and locale persistence',
  );
  await p.close();
  const locked = await start(320, 568, true);
  await locked.getByLabel('English').click();
  await locked.waitForSelector('.storage');
  await locked.evaluate(
    () => (document.documentElement.style.fontSize = '200%'),
  );
  await fit(locked);
  await locked.close();
}
try {
  await touchRegression();
  await runFlow();
  await testSizes();
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
