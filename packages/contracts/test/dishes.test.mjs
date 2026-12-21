import test from 'node:test';
import assert from 'node:assert/strict';
import { readSearch, searchPublished } from '../dist/search.js';
import { fixtureId, fixtureText, publishedFixtures } from '../dist/demo.js';

test('dish search has its own query and integer price boundary', () => {
  const s = readSearch({
    q: 'Центр',
    dishQuery: '  Рол  ',
    itemPriceMaxMinor: 15000,
  });
  assert.ok('data' in s);
  assert.equal(s.data.dishQuery, 'рол');
  assert.equal(s.data.q, 'центр');
  assert.ok('error' in readSearch({ itemPriceMaxMinor: 150.01 }));
  assert.ok('error' in readSearch({ itemPriceMaxMinor: -1 }));
});

const { place } = publishedFixtures()[0];
const recent = {
  checkedAt: '2025-01-01T00:00:00Z',
  expiresAt: '2099-01-01T00:00:00Z',
  substances: { lactose: 'absent', milk: 'present' },
  vegan: 'no',
  crossContact: 'possible',
};
const roll = {
  id: fixtureId(700),
  name: fixtureText('Рол з огірком', 'Cucumber roll'),
  priceMinor: 15000,
  declaration: recent,
  features: ['sushi'],
};
const tea = {
  id: fixtureId(701),
  name: fixtureText('Чай', 'Tea'),
  priceMinor: 5000,
  declaration: { ...recent, vegan: 'yes', substances: { milk: 'absent' } },
  features: ['tea'],
};
function search(criteria, items = [roll, tea], places = [place]) {
  const { data } = readSearch(criteria);
  assert.ok(data);
  return searchPublished(
    places.map((p) => ({ ...p, menuItems: items })),
    data,
    'demo',
    '17',
  );
}
test('one published row must satisfy both prices, category, name and verified facts', () => {
  const s = {
    dishQuery: 'RoLL',
    itemPriceMaxMinor: 15000,
    averageBillMaxMinor: 20000,
    dishRequirements: ['lactoseFree'],
  };
  const result = search(s);
  assert.deepEqual(
    result.data[0].matchedDishes.map((m) => [m.id, m.revisionId, m.priceMinor]),
    [[roll.id, place.revisionId, 15000]],
  );
  for (const change of [
    { averageBillMaxMinor: 15000 },
    { itemPriceMaxMinor: 14999 },
    { include: ['tea'] },
    { dishRequirements: ['vegan'] },
    { dishRequirements: ['dairyFree'] },
    { dishRequirements: ['noSugar'] },
    { dishRequirements: ['meatFree'] },
    { exclude: ['meat'] },
  ]) {
    assert.equal(search({ ...s, ...change }).meta.total, 0);
  }
  for (const priceMinor of [null, 15001])
    assert.equal(search(s, [{ ...roll, priceMinor }, tea]).meta.total, 0);
  assert.equal(search({ dishQuery: 'рол', include: ['sushi'] }).meta.total, 1);
  assert.equal(search({}, [roll]).data[0].matchedDishes, undefined);
});
test('unknown, future and expired claims cannot supply exclusions or confirmations', () => {
  for (const declaration of [
    undefined,
    { ...recent, substances: {} },
    { ...recent, expiresAt: '2025-01-02T00:00:00Z' },
    { ...recent, checkedAt: '2097-01-01T00:00:00Z' },
  ]) {
    const items = [
      {
        ...roll,
        declaration,
        features: ['lactoseFree', 'sugarFree', 'vegetarian'],
      },
    ];
    for (const dishRequirements of [
      ['noSugar'],
      ['lactoseFree'],
      ['meatFree'],
      ['nutFree'],
    ])
      assert.equal(search({ dishRequirements }, items).meta.total, 0);
    assert.equal(
      search({ dishQuery: 'рол', exclude: ['meat'] }, items).meta.total,
      0,
    );
  }
  assert.ok(readSearch({ dishRequirements: ['invented'] }).error);
  assert.ok(readSearch({ dishRequirements: ['vegan', 'vegan'] }).error);
});
test('page totals count venues with matching positions, not positions or photo menus', () => {
  const places = publishedFixtures().map((f) => f.place);
  const response = search(
    { page: 2, pageSize: 1, itemPriceMaxMinor: 15000 },
    [tea, roll],
    places,
  );
  assert.equal(response.meta.total, 3);
  assert.equal(response.data[0].id, fixtureId(2));
  assert.deepEqual(
    response.data[0].matchedDishes.map((m) => m.id),
    [tea.id, roll.id],
  );
});

test('quick choices narrow the same item even with a multi-category menu', () => {
  assert.equal(
    search({ dishQuery: 'рол', dishCategories: ['coffee', 'dessert'] }).meta
      .total,
    0,
  );
  assert.equal(
    search({ dishQuery: 'рол', dishCategories: ['coffee', 'lunch'] }).meta
      .total,
    1,
  );
  assert.ok(readSearch({ dishCategories: ['lunch'] }).error);
});
