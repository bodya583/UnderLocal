import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';

export async function reportFlow(base, login, password) {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errors = [];
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    const root = base + '/places/00000000-0000-4000-8000-000000000004';
    const tap = async (s) => p.locator(s).first().tap();
    async function shot(name) {
      if (!process.env.P15_SHOTS) return;
      await p.waitForTimeout(320);
      await p.screenshot({ path: join(process.env.P15_SHOTS, name + '.png') });
    }
    await p.goto(root + '/menu');
    await p.waitForSelector('.report-price');
    await shot('menu');
    await tap('.report-price');
    await p.fill('.fy-report input', '332,50');
    await shot('price');
    const url = base + '/api/suggestions';
    await p.route(url, (r) => r.abort(), { times: 1 });
    await tap('.fy-report .primary');
    await p.waitForSelector('.fy-report [role=alert]');
    assert.equal(await p.inputValue('.fy-report input'), '332,50');
    await tap('.fy-report .primary');
    await p.waitForSelector('.receipt');
    await shot('received');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.fy-report', { state: 'detached' });
    await p.goto(root);
    await tap('.report-place');
    await p.fill('.fy-report textarea', 'Відчинено з дев’ятої у неділю');
    await tap('.fy-report .primary');
    await p.waitForSelector('.receipt');
    await p.goto(base + '/explore?view=map');
    await tap('.open-settings');
    await tap('.report-new');
    await p.fill('.fy-report [name=place]', 'Мигдаль і кава');
    await p.fill('.fy-report [name=address]', 'вул. Затишна, 12');
    await shot('new');
    await tap('.fy-report .primary');
    await p.waitForSelector('.receipt');
    await p.goto(base + '/team/places?inbox=1');
    await p.fill('.signin [name=login]', login);
    await p.fill('.signin [name=password]', password);
    await tap('.signin .primary');
    await p.waitForSelector('.case-actions button:not([disabled])');
    assert.equal(await p.locator('.queue-list button').count(), 3);
    await shot('inbox390');
    await p.setViewportSize({ width: 1240, height: 925 });
    await p.waitForSelector('.case-actions button:first-child:enabled');
    await shot('inbox');
    await tap('.case-actions button:first-child');
    await tap('.case-decision button.primary');
    await p.waitForSelector('.queue-done');
    await p.waitForSelector('.queue-list button:has-text("Ціна страви")');
    await tap('.queue-list button:has-text("Ціна страви")');
    await p.waitForSelector('.case-price');
    await shot('compare');
    await tap('.case-actions button:last-child');
    await tap('.case-decision button.primary');
    await p.waitForSelector('.queue-list button:only-child');
    await tap('.case-actions button:has-text("Долучити")');
    await tap('.case-match button');
    await tap('.case-decision button.primary');
    await p.waitForSelector('.queue-empty');
    await p.evaluate(() => {
      localStorage.setItem('fynway.locale.v1', 'en');
      localStorage.setItem(
        'fynway.layers.v1',
        JSON.stringify({ theme: 'night' }),
      );
    });
    await p.reload();
    await p.waitForSelector('.queue-empty');
    await tap('.queue-tabs button:last-child');
    await p.waitForSelector('.queue-case');
    assert.equal(await p.locator('.queue-list button').count(), 3);
    await shot('reviewed');
    assert.notEqual(
      await p
        .locator('.team header')
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(255, 255, 255)',
    );
    await p.setViewportSize({ width: 320, height: 720 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p.goto(root + '/menu');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.focus('.report-price');
    await p.keyboard.press('Enter');
    await p.waitForSelector('.fy-report');
    assert.match(await p.innerText('.fy-report'), /Report a price/);
    for (const width of [320, 375, 430, 768, 1280]) {
      await p.setViewportSize({ width, height: 740 });
      assert(
        await p
          .locator('.fy-report')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      if (width === 320) await shot('en320');
    }
    await p.keyboard.press('Escape');
    await p.route('**/api/suggestions/status', (r) =>
      r.fulfill({ json: { data: { enabled: false } } }),
    );
    await p.reload();
    await p.waitForSelector('.item');
    assert.equal(await p.locator('.report-price').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'P15 mobile/desktop submissions, retry, moderation, English keyboard, opt-out passed',
    );
  } finally {
    await browser.close();
  }
}
