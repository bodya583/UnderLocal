import test from 'node:test';
import assert from 'node:assert/strict';
import { publicDemo, O, fixtureId } from '../dist/demo.js';
import { readSearch } from '../dist/fynway.js';
test('S2 uses the published cap in kopiykas, not a menu item', () => {
  const response = publicDemo().search({
    category: 'coffee',
    averageBillMaxMinor: 20000,
    radiusMeters: 1000,
    origin: O,
  });
  assert.deepEqual(
    response.data.map((row) => row.id),
    [fixtureId(1)],
  );
});
test('S4 requires an explicit origin', () => {
  assert.deepEqual(readSearch({ radiusMeters: 500 }).error.fields, [
    { path: 'origin', code: 'ORIGIN_REQUIRED' },
  ]);
});
