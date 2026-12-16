import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const host = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
try {
  for (const width of [320, 390, 1440]) {
    const p = await b.newPage({
      viewport: { width, height: 844 },
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(4500);
    await p.goto(host + '/missing');
    for (const lang of ['en', 'uk']) {
      await p.click('.preferences-button');
      await p
        .locator('.preferences-dialog .switch button[lang=' + lang + ']')
        .first()
        .click();
      await p.waitForSelector('html[lang=' + lang + ']');
      await p.reload();
      await p.waitForSelector('html[lang=' + lang + '] .preferences-button');
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.goto(host + '/places/00000000-0000-4000-8000-000000000001/menu');
    await p.waitForFunction(() => document.title.includes('Меню'));
    await p.close();
  }
  console.log('Routes, language reload and narrow fallback passed');
} finally {
  await b.close();
}
