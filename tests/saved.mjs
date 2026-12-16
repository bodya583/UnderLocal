import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({
  channel: process.env.CHANNEL ?? 'chrome',
});
const key = 'fynway.favourites.v1';
const id = (n) => '00000000-0000-4000-8000-00000000000' + n;
async function check() {
  try {
    const c = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
      hasTouch: true,
    });
    const p = await c.newPage();
    p.setDefaultTimeout(13000);
    await p.goto(host + '/explore?view=list');
    await p.waitForSelector('.row');
    if (process.env.DISABLED) {
      assert.equal(await p.locator('[data-save], .saved-link').count(), 0);
      await p.goto(host + '/saved');
      await p.waitForSelector('main.fallback');
      await p.goto(host + '/team/login');
      await p.waitForSelector('.signin');
      console.log('Disabled saved route, guest list and team login passed');
      return;
    }
    const row = p.locator('.rows [data-save$="001"]').first();
    assert.equal(await row.count(), 1, 'Save action on catalogue rows');

    const saved = async (page = p) =>
      page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), key);
    const waitList = async (ids, page = p) =>
      page.waitForFunction(
        ([k, ids]) =>
          JSON.stringify(JSON.parse(localStorage.getItem(k) || '[]')) ===
          JSON.stringify(ids),
        [key, ids],
      );
    await row.focus();
    await p.keyboard.press('Enter');
    await waitList([id(1)]);
    assert(await row.evaluate((e) => e === document.activeElement));
    await p.click('[data-place$="001"]');
    await p.waitForSelector('.preview .heart[aria-pressed=true]');
    await p.click('[data-return=details]');
    await p.waitForSelector('.detail .heart[aria-pressed=true]');
    await p.click('.detail .heart');
    await waitList([]);
    await p.click('.saved-feedback button:has(.lucide-undo-2)');
    await waitList([id(1)]);
    await p.goto(host + '/saved');
    await p.waitForSelector('.saved-place');
    await p.reload();
    await p.waitForSelector('.saved-place');
    await p.click('.saved-menu');
    await p.waitForSelector('.menu .item');
    await p.goBack();
    await p.waitForSelector('.saved-place');
    const p2 = await c.newPage();
    await p2.goto(host + '/places/' + id(1));
    await p2.click('.record-name .heart');
    await p.waitForSelector('.saved-empty');
    await p2.close();
    await p.goto(host + '/explore?view=list');
    for (const n of [2, 1, 3, 4])
      await p.click('.rows [data-save$="00' + n + '"]');
    await p.waitForSelector(
      '.guest-dialog[open], .saved-feedback[data-active=true]',
    );
    assert.deepEqual(await saved(), [id(2), id(1), id(3)]);
    await p.goto(host + '/explore?view=map');
    await p.click('.open-settings');
    await p.click('.settings .switch [lang=en]');
    await p.keyboard.press('Escape');
    await p.goto(host + '/saved');
    await p.click('.clear-saved');
    await p.keyboard.press('Escape');
    assert.equal((await saved()).length, 3);
    await p.click('.clear-saved');
    await p.click('.saved-confirm .danger');
    await waitList([]);
    assert.equal(
      await p.evaluate(() => localStorage.getItem('fynway.locale.v1')),
      'en',
    );
    await p.click('.saved-feedback button:has(.lucide-undo-2)');
    await waitList([id(2), id(1), id(3)]);
    await p.evaluate((k) => localStorage.setItem(k, '{'), key);
    await p.reload();
    await p.waitForSelector('.saved-warning');
    await p.evaluate(
      ([k, ids]) => localStorage.setItem(k, JSON.stringify(ids)),
      [key, [id(5), id(1), id(1), 'bad']],
    );
    await p.route('**/api/places/' + id(1), (r) => r.abort());
    await p.reload();
    await p.waitForSelector('.saved-list .lucide-cloud-off');
    await p.waitForSelector('.saved-list .lucide-map-pin-off');
    assert.equal(await p.locator('.saved-list li').count(), 2);
    assert(!(await p.locator('.saved-list').innerText()).includes(id(5)));
    await p.unroute('**/api/places/' + id(1));
    await p
      .locator('.saved-problem:has(.lucide-cloud-off) button:not(.heart)')
      .click();
    await p.waitForSelector('.saved-place');
    await p.click('.saved-problem .heart');
    await waitList([id(1)]);
    for (const width of [320, 375, 390, 430, 768, 1000, 1440]) {
      await p.setViewportSize({ width, height: 820 });
      assert(
        await p.evaluate(() =>
          Array.from(
            document.querySelectorAll('.top,.saved,.saved-list'),
          ).every((e) => e.scrollWidth <= e.clientWidth + 1),
        ),
        'overflow ' + width,
      );
    }
    for (const block of [true, false]) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
      });
      await page.addInitScript((block) => {
        if (block)
          Object.defineProperty(window, 'localStorage', {
            get() {
              throw new DOMException('denied', 'SecurityError');
            },
          });
        else
          Storage.prototype.setItem = function () {
            throw new DOMException('quota', 'QuotaExceededError');
          };
      }, block);
      await page.goto(host + '/places/' + id(1));
      await page.click('article .heart');
      await page.click('.saved-link');
      await page.waitForSelector('.saved-place');
      assert.match(
        await page.locator('.saved-scope').innerText(),
        /перезавантаження/,
      );
      await page.close();
    }
    console.log(
      'Saved list, keyboard, two tabs, menu, consent, undo, unavailable ID, failed read, storage errors and retry passed',
    );
  } finally {
    await browser.close();
  }
}
await check();
