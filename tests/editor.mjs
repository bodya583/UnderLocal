import { chromium } from 'playwright';
import assert from 'node:assert/strict';
export async function editorFlow(site, api, login, secret) {
  const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/api/**', async (route) => {
      const req = route.request();
      const response = await route.fetch({ url: req.url().replace(site, api) });
      await route.fulfill({ response });
    });
    await p.goto(site + '/team/login');
    await p.fill('[name=login]', login);
    await p.fill('[name=password]', secret);
    await p.locator('.signin .primary').click();
    await p.waitForSelector('.directory a');
    await p.click('.team-title a');
    await p.waitForSelector('.workspace');
    await p.locator('.translation input').first().fill('Перевірка інтерфейсу');
    await p.click('.preferences-button');
    await p.click('.preferences-dialog .switch [lang=en]');
    await p.keyboard.press('Escape');
    assert.equal(
      await p.locator('.translation input').first().inputValue(),
      'Перевірка інтерфейсу',
    );
    await p.click('.commit .primary');
    await p.waitForSelector('.success');
    for (let i = 1; i < 5; i++) {
      await p.locator('.workspace nav button').nth(i).click();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.setViewportSize({ width: 1380, height: 920 });
    await p.click('.preferences-button');
    await p.click('.preferences-dialog .switch [lang=uk]');
    await p.keyboard.press('Escape');
    await p.click('.return');
    await p
      .locator('.directory a')
      .filter({ hasText: 'Жовток' })
      .first()
      .click();
    await p.waitForSelector('.workspace');
    await p.click('.team header>button');
    await p.waitForSelector('.signin');
    assert.deepEqual(errors, []);
    console.log(
      'Editor sign-in, new draft, language, tabs, existing draft, logout passed',
    );
  } finally {
    await b.close();
  }
}
