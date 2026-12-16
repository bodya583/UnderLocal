import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
export async function guestFlow(site, api) {
  const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
  const auth = { login: randomUUID(), password: randomUUID() };
  const errors = [];
  const key = 'fynway.favourites.v1';
  async function device(width) {
    const p = await b.newPage({
      viewport: { width, height: 844 },
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(13000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/api/**', async (route) => {
      const response = await route.fetch({
        url: route.request().url().replace(site, api),
      });
      await route.fulfill({ response });
    });
    return p;
  }
  async function submit(p, credentials = auth) {
    await p.fill('.guest-dialog [name=login]', credentials.login);
    await p.fill('.guest-dialog [name=password]', credentials.password);
    await p.keyboard.press('Enter');
  }
  const local = (p) =>
    p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), key);
  try {
    const phone = await device(390);
    await phone.goto(site + '/explore?view=list');
    for (const n of [1, 2, 3, 4])
      await phone.click('.rows [data-save$="00' + n + '"]');
    await phone.waitForSelector('.guest-dialog[open]');
    await submit(phone);
    await phone.waitForSelector('.import-guest');
    await phone.waitForFunction(
      () => document.querySelectorAll('.compare-group input').length === 4,
    );
    await phone.click('.guest-skip');
    await phone.waitForSelector('.rows .heart[aria-pressed=false]');
    assert.equal(
      await phone.locator('.rows .heart[aria-pressed=true]').count(),
      0,
    );
    await phone.click('.saved-link');
    await phone.click('.guest-bar .compare');
    await phone.waitForFunction(
      () => document.querySelectorAll('.compare-group input').length === 3,
    );
    await phone.click('.import-guest');
    await phone.waitForSelector('.saved-place');
    await phone.waitForFunction(
      () => document.querySelectorAll('.saved-place').length === 3,
    );
    const desktop = await device(1280);
    await desktop.goto(site + '/explore?view=map');
    await desktop.click('.open-settings');
    await desktop.click('.settings .switch [lang=en]');
    await desktop.keyboard.press('Escape');
    await desktop.goto(site + '/saved');
    await desktop.click('.guest-open');
    await submit(desktop);
    await desktop.waitForFunction(
      () => document.querySelectorAll('.saved-place').length === 3,
    );
    assert.deepEqual(await local(desktop), []);
    await desktop.route('**/api/me/saved', (r) => r.abort());
    await desktop.locator('.saved-list .heart').first().click();
    await desktop.waitForSelector('.saved-feedback .lucide-refresh-cw');
    await desktop.unroute('**/api/me/saved');
    await desktop.click('.saved-feedback button:has(.lucide-refresh-cw)');
    await desktop.waitForFunction(
      () => document.querySelectorAll('.saved-place').length === 2,
    );
    await phone.reload();
    await phone.waitForFunction(
      () =>
        !!document.querySelector('.guest-bar .compare') &&
        document.querySelectorAll('.saved-place').length === 2,
    );
    await phone.click('.guest-open');
    await phone.click('.logout-guest');
    await phone.waitForFunction(
      () => document.querySelectorAll('.saved-place').length === 3,
    );
    assert.equal((await local(phone)).length, 3);
    await desktop.click('.guest-open');
    await desktop.click('.delete-guest');
    await desktop.fill('.guest-dialog [name=password]', auth.password);
    await desktop.click('.guest-dialog .danger');
    await desktop.waitForSelector('.saved-empty');
    assert.equal(await desktop.locator('.saved-place').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'Fourth save, keyboard registration, skip, compare, import, second browser, offline retry, sign-out and deletion passed',
    );
  } finally {
    await b.close();
  }
}
