import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesFeatures, readSearch } from '../dist/fynway.js';
test('diet and ingredient requirements apply to a single confirmed item', () => {
  const tags = [
    'italian',
    'pasta',
    'coffeeDrink',
    'lactoseFree',
    'lfCream',
    'wifi',
  ];
  const search = {
    include: ['italian', 'ukrainian', 'pasta', 'lactoseFree', 'wifi'],
  };
  assert.equal(
    matchesFeatures(tags, search, [['pasta'], ['coffeeDrink', 'lactoseFree']]),
    false,
  );
  assert.equal(
    matchesFeatures(tags, search, [['pasta', 'lactoseFree', 'lfCream']]),
    true,
  );
  assert.equal(matchesFeatures(tags, search, []), false);
  assert.equal(
    matchesFeatures(tags, { include: ['dairyFree'] }, [
      ['pasta', 'lactoseFree'],
    ]),
    false,
  );
  assert.equal(matchesFeatures(tags, { exclude: ['wifi'] }), false);
  assert.ok('error' in readSearch({ include: ['pasta'], exclude: ['pasta'] }));
  assert.ok('error' in readSearch({ include: ['invented'] }));
});
