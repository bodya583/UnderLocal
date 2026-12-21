import { mockMap, vectorTile } from './map-tiles.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({
  channel: process.env.CHANNEL ?? 'chrome',
});
const issues = [];
async function start(width, height, blocked = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
  });
  await mockMap(page);
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('request', (r) => {
    if (
      !r.url().startsWith(host + '/') &&
      !r.url().startsWith('blob:') &&
      !vectorTile.test(r.url())
    )
      issues.push(r.url().split('?')[0]);
  });
  page.setDefaultTimeout(12000);
  if (blocked)
    await page.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw Error('blocked');
        },
      }),
    );
  await page.goto(host);
  await page.waitForSelector('.fyn');
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function fit(p) {
  assert.deepEqual(
    await p.evaluate(() => {
      const errors = [];
      for (const el of document.querySelectorAll(
        'html,.welcome-head,.journey,.floating-bar,.catalog,.tools,.scroller,.panel-body,.choices,.summary',
      )) {
        if (el.scrollWidth - el.clientWidth > 1)
          errors.push([el.className, el.clientWidth, el.scrollWidth]);
      }
      return errors;
    }),
    [],
  );
}
async function testSizes() {
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [375, 812],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1000, 720],
    [1280, 800],
    [1440, 900],
    [2560, 1080],
  ]) {
    const p = await start(width, height);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    const $ = (s) => p.locator(s);
    await $('.cuisines button').first().tap();
    await fit(p);
    await $('.next-step').tap();
    await $('.next-step').tap();
    await $('.submit').tap();
    await p.waitForSelector('.layout');
    for (const language of ['English', 'Українська']) {
      await $('.open-settings').tap();
      assert.equal(await $('.settings [lang=uk]').textContent(), 'UA');
      await $('dialog[open]').getByLabel(language).tap();
      await fit(p);
      await p.keyboard.press('Escape');
      await p.waitForSelector('dialog[open]', { state: 'detached' });
      assert.equal(
        await $('.tools [data-category=coffee]').textContent(),
        language === 'English' ? 'Coffee' : 'Кава',
      );
      assert.equal(
        await $('.tools .choices')
          .locator('[data-category=coffee]')
          .getAttribute('aria-pressed'),
        'true',
      );
      await fit(p);
      await $('.tab-map').tap();
      await fit(p);
      await $('.tab-list').click();
      assert.equal(await $('.tab-table').count(), 0);
      assert.equal(await $('.return-map').count(), Number(width <= 820));
      assert.equal(await $('.glass-rail').count(), Number(width > 820));
      await fit(p);
      await $('.tab-map').tap();
    }
    await p.close();
    console.log('V1', width, height);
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

  await p.click('.next-step');
  await p.click('.next-step');
  const control = p.locator('.radar');
  // Measure the dial only after the step's slide-in has settled.
  await control.waitFor();
  await p.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime < Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  await control.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const a = await control.boundingBox();
  const cx = a.x + a.width / 2,
    cy = a.y + a.width / 2;
  const startTouch = () => send('touchStart', cx, cy);
  const radius = () => p.locator('.radar').getAttribute('aria-valuetext');
  await startTouch();
  await send('touchMove', cx + a.width * 0.405, cy);
  await p.waitForTimeout(90);
  assert.equal(await radius(), '4,5 км');
  await send('touchCancel');
  await p.waitForTimeout(90);
  assert.equal(await radius(), 'Без обмежень');
  await startTouch();
  await send('touchMove', cx + a.width * 0.405, cy);
  await send('touchEnd');
  await p.waitForTimeout(90);
  assert.equal(await radius(), '4,5 км');
  const before = await p.evaluate(() => window.scrollY);
  await send('touchStart', cx, cy);
  for (let j = 1; j <= 6; j++)
    await send('touchMove', cx, cy + j * a.width * 0.045);
  await send('touchEnd');
  await p.waitForTimeout(200);
  assert((await p.evaluate(() => window.scrollY)) === before);
  assert.equal(await radius(), '3 км');
  await p.close();
  console.log('V2 radial touch, cancellation and ring capture');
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
  const art = $('.cuisines .food-art > img');
  assert.equal(await art.count(), 5);
  assert.deepEqual(await $('.cuisines button').allTextContents(), [
    'Кава',
    'Обід',
    'Десерти',
    'Сніданки',
    'Фастфуд',
  ]);
  await art.evaluateAll((images) =>
    Promise.all(images.map((image) => image.decode())),
  );
  assert.equal(await $('head link[rel="icon"]').count(), 1);
  await $('.cuisines button').first().tap();
  await $('.next-step').tap();
  await p.waitForTimeout(420);
  await text('.budget .amount', /Без обмежень/);
  const upper = $('.bounds input').last();
  assert.equal(await upper.inputValue(), '');
  assert.match(await upper.getAttribute('placeholder'), /^5\s000$/);
  assert.equal(
    await $('.range-line input').last().getAttribute('max'),
    '500000',
  );
  await upper.fill('15 000');
  await upper.press('Enter');
  await text('.budget .amount', /5\s000 грн/);
  await $('.budget .remove').tap();
  assert.equal(
    await $('.range-fill').evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    ),
    'rgb(255, 255, 255)',
  );
  const line = $('.range-line');
  const rect = await line.boundingBox();
  const { mouse, keyboard } = p;
  const x = rect.x + 14 + (rect.width - 28) * 0.12,
    y = rect.y + 24;
  await mouse.move(rect.x + rect.width - 15, y);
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
  await $('.next-step').tap();
  await p.waitForTimeout(420);
  const arc = $('.radar');
  const a = await arc.boundingBox();
  assert(a.width >= 0.85 * p.viewportSize().width);
  assert.equal(
    await arc
      .locator('circle[stroke-dasharray],g[stroke-dasharray] circle')
      .count(),
    2,
  );
  assert.equal(await arc.locator('.food-art').count(), 0);
  await check('.radar .radius-disc');
  const ax = a.x + a.width / 2,
    ay = a.y + a.width * 0.2525;
  await mouse.click(ax, ay);
  await text('.radar .amount', /2,75 км/);
  assert.equal(
    await arc.locator('.amount').getAttribute('data-limited'),
    'true',
  );
  await $('.km-entry input').tap();
  await $('.km-entry input').fill('1,35');
  await $('.km-entry input').press('Enter');
  await text('.distance .amount', /1,35 км/);
  for (const [input, expected] of [
    ['12,5', '12,5 км'],
    ['30.25', '30,25 км'],
    ['1.35', '1,35 км'],
  ]) {
    await $('.km-entry input').fill(input);
    await $('.km-entry input').press('Enter');
    assert.equal(await $('.radar').getAttribute('aria-valuetext'), expected);
  }
  await arc.press('End');
  await text('.distance .amount', /5 км/);
  await arc.press('Home');
  await arc.press('ArrowUp');
  await arc.press('ArrowUp');
  await text('.distance .amount', /1 км/);
  await mouse.move(ax, ay);
  await mouse.down();
  await mouse.move(ax + 150, ay);
  await keyboard.press('Escape');
  await mouse.up();
  await text('.distance .amount', /1 км/);
  console.log('V2 pointer drag, keyboard, cancellation, step');

  await $('.submit').click();
  await check('dialog .notice');
  await p.context().setGeolocation({ latitude: 50.25, longitude: 28.65 });
  await p.context().grantPermissions(['geolocation']);
  await $('.origin .gps-request').click();
  await check('.point:has-text("Місце вибрано")');
  await $('.submit').dblclick();
  await check('.layout');
  assert.equal(await p.evaluate(() => history.state.step), 1);
  await back('.next-step');
  await check('#screen-start:focus');
  await $('.next-step').tap();
  await text('.budget .amount', /200 грн/);
  await $('.next-step').tap();
  await $('.submit').click();
  await check('.marker button');
  for (const selector of [
    '.floating-bar .search',
    '.glass-rail',
    '.map-point',
  ]) {
    assert.deepEqual(
      await $(selector).evaluate((el) => {
        const style = getComputedStyle(el);
        return [style.backgroundImage, style.borderWidth, style.backdropFilter];
      }),
      ['none', '1px', 'blur(22px)'],
    );
  }
  assert.equal(await $('.reel-open').count(), 1);
  const route = $('.reel-route');
  const url = new URL(await route.getAttribute('href'));
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/');
  assert.deepEqual([...url.searchParams.keys()], ['api', 'destination']);
  assert.match(url.searchParams.get('destination'), /^-?[\d.]+,-?[\d.]+$/);
  assert.equal(await route.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(
    await route.locator('svg').evaluate((el) => getComputedStyle(el).color),
    'rgb(255, 255, 255)',
  );
  await $('.tab-list').tap();
  await check('.rows [data-place]');
  assert.equal(await $('.rows [data-place]').count(), 1);
  await $('.return-map').tap();
  await check('.marker button');
  await $('.map-filters').tap();
  await $('dialog .choices button').last().tap();
  await back('.map-filters:focus');
  assert.equal(
    await $('.tools .choices button').nth(1).getAttribute('aria-pressed'),
    'true',
  );
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await $('.tab-map').tap();
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  assert.equal(await $('.marker').count(), 1);
  await text('.pin-info strong', /Жовток і хліб/);
  await text('.pin-info small', /200 грн/);
  assert.match(await $('.marker button').getAttribute('data-places'), /001$/);
  console.log('V3 S2 single submission, Back during motion, reduced motion');
  await $('.marker button').tap();
  const swipe = async (dy) => {
    const handle = await $('.grip').boundingBox();
    await mouse.move(handle.x + 45, handle.y + 20);
    await mouse.down();
    await mouse.move(handle.x + 45, handle.y + 20 + dy, { steps: 6 });
    await mouse.up();
  };
  await swipe(100);
  await check('.marker button:focus');
  await p.waitForSelector('dialog[open]', { state: 'detached' });
  await $('.marker button').tap();
  await swipe(-80);
  await check('.detail .actions');
  await back('.preview');
  await $('.preview [data-return=details]').tap();
  await $('.detail .primary').tap();
  await text('dialog .item', /123,45 грн/);
  assert.equal(await $('.menu .switch').count(), 0);
  await back('.detail .primary:focus');
  await back('.preview [data-return=details]:focus');
  await back('.marker button:focus');
  await $('.open-settings').tap();
  await $('.settings').getByLabel('English').tap();
  await p.keyboard.press('Escape');
  await $('.marker button').tap();
  await $('.preview .primary').tap();
  await text('dialog .item', /UAH 123.45/);
  await back('.preview');
  await back('.marker button:focus');
  await $('.map-filters').tap();
  await $('.budget .remove').tap();
  await $('.filters .primary').tap();
  await check('.marker button[data-places*=","]');
  await p.waitForSelector('dialog[open]', { state: 'detached' });
  const pins = await $('.marker button').evaluateAll((nodes) =>
    nodes.flatMap((n) => n.dataset.places.split(',')).sort(),
  );
  await $('.marker button[data-places*="000000000006"]').tap();
  assert((await $('.group [data-place]').count()) >= 2);
  await $('.group [data-place$="006"]').tap();
  await $('.preview .primary').tap();
  await check('.paper-menu');
  await back('.preview');
  await back('.marker button:focus');
  await $('.tab-list').tap();
  const rows = await $('.catalog [data-place]').evaluateAll((nodes) =>
    nodes.map((n) => n.dataset.place),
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
    [6, /Test menu F6/],
  ]) {
    await $('.catalog [data-place$="' + n + '"]').tap();
    await $('dialog .actions .primary').click();
    await check('dialog .menu .item,dialog .menu .message,dialog .paper-menu');
    await text('dialog', expected);
    await back('dialog .actions');
    await back('.catalog button:focus');
  }

  await $('.search input').fill('xyz');
  await check('.message');
  await $('.message button:not(.edit-criteria)').click();
  await check('.row');
  await p.route('**/places/search', (route) => route.abort(), { times: 1 });
  await $('.search input').fill('test');
  await check('.catalog .message');
  await $('.catalog .message button').click();
  await p.waitForSelector('.catalog .skeleton', { state: 'hidden' });
  await $('.search button:has(.lucide-x)').click();
  await check('.row');
  await p.context().clearPermissions();
  await $('.tab-map').tap();
  await $('.map-point').click();
  await $('.gps-request').click();
  await check('dialog .warn');
  await p.keyboard.press('Escape');
  assert.doesNotMatch(
    await p.evaluate(() =>
      JSON.stringify([location.href, history.state, localStorage]),
    ),
    /50\.25|28\.65|xyz/,
  );
  await p.reload();
  await check('.fyn');
  assert.equal(await $('html').getAttribute('lang'), 'en');
  console.log('V5 failed, empty, denied, menu states and locale persistence');
  await p.close();
  const locked = await start(320, 568, true);
  await locked.goto(host + '/explore?view=map');
  await locked.locator('.open-settings').click();
  await locked.locator('dialog').getByLabel('English').click();
  await locked.waitForSelector('.storage');
  await locked.keyboard.press('Escape');
  await locked.evaluate(
    () => (document.documentElement.style.fontSize = '200%'),
  );
  await fit(locked);
  await locked.close();
}

async function desktop() {
  const p = await start(1280, 800),
    $ = (s) => p.locator(s);
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  for (let i = 0; i < 3; i++) await $('.skip-step').click();
  await $('.tab-list').click();
  await p.waitForSelector('.row');
  await p.keyboard.press('Control+k');
  await checkFocus('.search input');
  async function checkFocus(s) {
    await p.waitForSelector(s + ':focus');
  }
  await $('.search input').fill('тест f1');
  await p.waitForFunction(() => document.querySelectorAll('.row').length === 1);
  await $('.search input').fill('Михайлівська');
  await p.waitForFunction(() => document.querySelectorAll('.row').length === 2);
  await $('.search button:has(.lucide-x)').click();
  await p.waitForSelector('.row[data-place$="002"]');
  await $('.row').first().focus();
  await p.keyboard.press('ArrowDown');
  await checkFocus('[data-place$="002"]');
  await $('.tab-map').click();
  await $('.renderer canvas').press('+');
  await $('.renderer canvas').press('ArrowRight');
  await $('.renderer canvas').press('-');
  await $('.tab-list').click();
  await $('.row').first().click();
  await p.waitForSelector('dialog[open] .preview .compare-start');
  await $('dialog[open] .compare-start').click();
  await p.waitForSelector('.pick-place');
  for (const place of await $('.pick-place').all()) await place.click();
  await $('.pick .primary').click();
  await p.waitForSelector('.comparison-options select');
  await p.selectOption('.comparison-options select', 'lactoseFree');
  await $('th button').nth(1).click();
  const first = async () =>
    $('.comparison [data-place]').first().getAttribute('data-place');
  assert.match(await first(), /004$/);
  await $('th button').nth(1).click();
  assert.match(await first(), /006$/);
  assert.match(
    await $('.comparison [data-place]').last().getAttribute('data-place'),
    /003$/,
  );
  await $('.copy button').first().click();
  await p.waitForSelector('.toast');
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    'вул. Михайлівська, 12',
  );
  await $('td button[data-place]').first().click();
  await p.keyboard.press('Escape');
  await p.waitForSelector('.comparison');
  await $('.panel-bar .icon:last-child').click();
  await p.waitForSelector('dialog', { state: 'hidden' });
  await $('.go-home').click();
  await p.waitForSelector('.welcome');
  assert.equal(
    await $('.brand-name').getAttribute('src'),
    '/fynway-logo-white.svg',
  );
  assert.equal(
    await $('.brand-pin').getAttribute('src'),
    '/fynway-pin-white.svg',
  );
  console.log(
    'Desktop search, selection, keys, null ordering, clipboard, pan, zoom and home',
  );
  await p.close();
}
try {
  await touchRegression();
  await runFlow();
  await desktop();
  await testSizes();
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
