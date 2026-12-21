import { chromium } from 'playwright';
import assert from 'node:assert/strict';
export async function ownerFlow(site, api, auth, place, revoke, team) {
  const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
  try {
    const context = await b.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const p = await context.newPage();
    p.setDefaultTimeout(10500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/api/**', async (route) => {
      const response = await route.fetch({
        url: route.request().url().replace(site, api),
      });
      await route.fulfill({ response });
    });
    await p.goto(site + '/owner/places');
    await p.fill('[name=login]', auth.login);
    await p.fill('[name=password]', auth.password);
    await p.keyboard.press('Enter');
    await p.waitForSelector('a.business');
    assert.equal(await p.locator('a.business').count(), 2);
    await p.goto(site + '/claim/00000000-0000-4000-8000-000000000003');
    await p.waitForSelector('.claim-sheet');
    await p.click('.claim-sheet .primary');
    assert(!(await p.locator('[name=consent]').isChecked()));
    await p.locator('[name=consent]').focus();
    await p.keyboard.press('Space');
    await p.click('.preferences-button');
    await p.click('.preferences-dialog .switch [lang=en]');
    await p.keyboard.press('Escape');
    assert(await p.locator('[name=consent]').isChecked());
    await p.click('.claim-sheet .primary');
    await p.waitForSelector('a.business');
    await p.click('.preferences-button');
    await p.click('.preferences-dialog .switch [lang=uk]');
    await p.keyboard.press('Escape');
    await p.click('a.business[href$="' + place + '"]');
    await p.waitForSelector('.workspace');
    assert.equal(await p.locator('[data-tab="3"]').count(), 0);
    for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      for (const button of await p.locator('.workspace nav button').all()) {
        await button.click();
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          'overflow ' + width,
        );
      }
    }
    await p.locator('.workspace nav button').first().click();
    const draftName = p.locator('.translation input').first();
    await draftName.fill('Власна версія');
    await p.route(
      '**/api/owner/session',
      (route) =>
        route.fulfill({
          status: 503,
          json: { error: { code: 'UNAVAILABLE' } },
        }),
      { times: 1 },
    );
    await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
    await p.waitForSelector('.portal-screen:disabled');
    await p.click('[role=alert] button');
    await p.waitForSelector('.portal-screen:enabled');
    assert.equal(await draftName.inputValue(), 'Власна версія');
    await p.click('.commit .primary');
    await p.waitForSelector('.claim-sheet > .secondary');
    const [name, value] = team.cookie.split('=');
    await p.context().addCookies([{ name, value, url: site, httpOnly: true }]);
    const reviewer = await p.context().newPage();
    reviewer.setDefaultTimeout(8000);
    await reviewer.route('**/api/**', async (route) => {
      const response = await route.fetch({
        url: route.request().url().replace(site, api),
      });
      await route.fulfill({ response });
    });
    await reviewer.goto(site + '/team/claims');
    await reviewer.waitForSelector('.review-item');
    await reviewer.locator('.review-item [name=outlet]').check();
    await reviewer.locator('.review-item [name=authority]').check();
    await reviewer.click('.review-item .primary');
    await reviewer.waitForSelector('.success');
    await reviewer.locator('.review-nav button').nth(1).click();
    await reviewer.waitForSelector('.comparison');
    assert.match(
      await reviewer.locator('.comparison').innerText(),
      /Власна версія/,
    );
    await reviewer.close();
    await revoke();
    await p.waitForSelector('[role=alert]');
    assert.equal(await p.locator('.claim-sheet, .workspace').count(), 0);
    assert.equal(errors.length, 0, errors.join(' '));
    console.log(
      'Owner browser flow passed including consent, keyboard, languages, submission and open-tab revocation',
    );
  } finally {
    await b.close();
  }
}
