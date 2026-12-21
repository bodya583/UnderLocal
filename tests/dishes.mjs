// Run against an isolated showcase with SERVE_CLIENT and FYNWAY_DISH_SEARCH enabled.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mockMap } from './map-tiles.mjs';
const site = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const off = process.env.DISABLED_URL;
const browser = await chromium.launch({
  channel: process.env.CHANNEL ?? 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const client = await browser.newContext();
  const search = async (body, host = site) =>
    client.request.post(host + '/api/places/search', { data: body });
  assert.equal(
    (await (await client.request.get(site + '/api/ready')).json()).data.mode,
    'demo',
  );
  const s = {
    dishQuery: 'рол',
    itemPriceMaxMinor: 15000,
    dishRequirements: ['vegan'],
  };
  const { data } = await (await search(s)).json();
  assert.equal(data.length, 1);
  const first = data[0],
    hit = first.matchedDishes[0];
  assert.equal(hit.priceMinor, 12500);
  assert.equal(hit.name.translation, 'Cucumber roll');
  assert.equal(hit.declaration.crossContact, 'possible');
  assert.equal(
    (await (await search({ ...s, averageBillMaxMinor: 15000 })).json()).meta
      .total,
    0,
  );
  assert.equal(
    (await (await search({ ...s, dishQuery: 'Salmon' })).json()).meta.total,
    0,
  );
  const menu = site + '/api/places/' + first.id + '/menu';
  const publicItem = await (await client.request.get(menu)).json();
  for (const v of [publicItem, data])
    assert.doesNotMatch(
      JSON.stringify(v),
      /verification|reference|synthetic|translationReviewed/,
    );
  if (off) {
    const old = await client.newPage();
    assert.equal((await search(s, off)).status(), 422);
    assert.equal((await search({}, off)).status(), 200);
    assert.doesNotMatch(
      await (await client.request.get(menu.replace(site, off))).text(),
      /verification|reference|declaration/,
    );
    await old.goto(off + '/explore?view=list');
    await old.waitForSelector('.row');
    assert.equal(await old.locator('.dish-scope').count(), 0);
    await old.close();
  }
  for (const width of [390, 1360])
    for (const lang of ['uk', 'en']) {
      const mobile = width === 390;
      const p = await browser.newPage({
        viewport: { width, height: 844 },
        hasTouch: mobile,
        isMobile: mobile,
        reducedMotion: mobile ? 'reduce' : 'no-preference',
      });
      p.setDefaultTimeout(15000);
      const errors = [];
      p.on('pageerror', (err) => errors.push(err.message));
      await mockMap(p);
      await p.addInitScript((lang) => {
        localStorage.setItem('fynway.locale.v1', lang);
        if (lang === 'en')
          localStorage.setItem(
            'fynway.layers.v1',
            JSON.stringify({ theme: 'night', buildings: false, labels: true }),
          );
      }, lang);
      const $ = (s) => p.locator(s);
      await p.goto(site + '/explore?view=list');
      const scope = $('.dish-scope select');
      await $('.search input').fill('Норі');
      await scope.focus();
      await scope.selectOption('menu');
      await $('.search input').fill(lang === 'uk' ? 'рол' : 'roll');
      await $('.map-filters').click();
      const money = $('.dish-inputs input').last();
      await $('.filter-index input').fill(
        lang === 'uk' ? 'без цукру' : 'sugar-free',
      );
      await money.waitFor();
      await $('.filter-index input').fill('');
      await money.fill('150.001');
      assert.equal(await $('[data-return=apply]').isDisabled(), true);
      await money.fill(lang === 'uk' ? '150,00' : '150.00');
      await $('.dish-criteria button').nth(3).click();
      await $('[data-return=apply]').click();
      await $('.row[data-place="' + first.id + '"] .dish-name').waitFor();
      assert.deepEqual(
        await $('.row').evaluateAll((els) => els.map((e) => e.dataset.place)),
        [first.id],
      );
      const row = $('.row').first();
      await row.focus();
      await p.keyboard.press('Enter');
      const link = $('.dish-links button').first();
      await link.waitFor();
      assert.ok((await link.boundingBox()).width > 240);
      await link.focus();
      await p.keyboard.press('Enter');
      await p.waitForSelector('[data-match=true]:focus');
      const url = new URL(p.url());
      assert.equal(url.searchParams.get('item'), hit.id);
      assert.equal(url.searchParams.get('revision'), hit.revisionId);
      assert.equal(
        await $('[data-match=true]').getAttribute('id'),
        'dish-' + hit.id,
      );
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.reload();
      await p.waitForSelector('[data-match=true]:focus');
      url.searchParams.set('revision', first.id);
      await p.goto(url.href);
      await p.waitForSelector('.dish-changed');
      assert.equal(await $('[data-match=true]').count(), 0);
      await p.goto(site + '/explore?view=map');
      await scope.selectOption('menu');
      await $('.search input').fill(
        lang === 'uk' ? 'Рол з огірком' : 'Cucumber roll',
      );
      await p.waitForSelector('[data-places="' + first.id + '"]');
      assert.deepEqual(
        await $('[data-places]').evaluateAll((els) =>
          els.flatMap((el) => el.dataset.places.split(',')),
        ),
        [first.id],
      );
      await $('[data-places="' + first.id + '"]').click();
      await link.click();
      await p.waitForSelector('#dish-' + hit.id + ':focus');
      assert.deepEqual(errors, []);
      await p.close();
      console.log(
        'Dish search, list, map, keyboard, reload and stale link passed',
        width,
        lang,
      );
    }
} finally {
  await browser.close();
}
