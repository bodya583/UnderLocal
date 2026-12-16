import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: process.env.CHANNEL ?? 'chrome' });
const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const root = base + '/places/00000000-0000-4000-8000-00000000000';
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(7000);
  for (const [n, text] of [
    [1, '123,45 грн'],
    [2, 'Еспресо'],
    [3, 'Меню ще не додано'],
    [4, 'Тальятеле'],
    [5, 'Заклад недоступний'],
    [6, 'Тестове меню F6'],
  ]) {
    await p.goto(root + n + '/menu');
    await p.getByText(text, { exact: false }).first().waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await p.goto(root + '1');
  await p.waitForSelector('.weekly');
  const route = new URL(await p.locator('.route-link').getAttribute('href'));
  assert.equal(
    route.origin + route.pathname,
    'https://www.google.com/maps/dir/',
  );
  assert.equal(route.searchParams.get('api'), '1');
  assert.equal(route.searchParams.get('destination'), '50.25,28.65');
  assert(!route.searchParams.has('origin'));
  await p.waitForSelector('.route-action small');
  await p.click('.preferences-button');
  await p.click('.preferences-dialog .switch [lang=en]');
  await p.keyboard.press('Escape');
  await p.click('[data-return=menu]');
  await p.getByText('Avocado toast', { exact: false }).waitFor();
  await p.reload();
  await p.getByText('UAH 123.45').waitFor();
  await p.setViewportSize({ width: 1360, height: 820 });
  await p.goto(base + '/explore?view=list');
  await p.click('[data-place$="001"]');
  await p.waitForSelector('.preview .route-link');
  await p.click('dialog [data-return=details]');
  await p.click('dialog [data-return=menu]');
  await p.getByText('UAH 123.45').waitFor();
  await p.goBack();
  await p.waitForSelector('.weekly');
  await p.goBack();
  await p.waitForSelector('.preview');
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog', { state: 'hidden' });
  assert(
    await p
      .locator('[data-place$="001"]')
      .first()
      .evaluate((el) => el === document.activeElement),
  );
  console.log(
    'Deep links, menu variants, hidden ID, language, Back and focus passed',
  );
} finally {
  await b.close();
}
