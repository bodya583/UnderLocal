import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedFixtures } from '../dist/demo.js';
import { readSearch, searchPublished } from '../dist/search.js';

test('amenities distinguish missing and expired facts from no and combine before paging', () => {
  const now = Date.now();
  const fact = (state, scope, expired = false) => ({
    state,
    scope,
    checkedAt: new Date(now - 5000).toISOString(),
    validUntil: new Date(now + (expired ? -1000 : 86400000)).toISOString(),
  });
  const places = publishedFixtures().map(({ place }, index) => ({
    ...place,
    amenities: {
      ...(index === 0
        ? {}
        : { wifi: fact(index === 1 ? 'no' : 'yes', 'hall', index === 2) }),
      card: fact('yes', 'counter'),
      ramp: fact('yes', 'entrance'),
    },
  }));
  const query = (amenities, page = 1) => {
    const parsed = readSearch({ amenities, page, pageSize: 1 });
    assert.ok(parsed.data);
    return searchPublished(places, parsed.data, 'demo', '18');
  };
  assert.equal(query(undefined).meta.total, 5);
  const hit = query({ wifi: 'yes', card: 'yes' }, 2);
  assert.equal(hit.meta.total, 2);
  assert.equal(hit.data[0].id, places[4].id);
  assert.equal(query({ wifi: 'no' }).meta.total, 1);
  assert.equal(query({ wifi: 'unknown' }).meta.total, 2);
  assert.equal(query({ ramp: 'yes', stepFree: 'yes' }).meta.total, 0);
  assert.ok(readSearch({ amenities: { retired: 'yes' } }).error);
});

test('retired URL keys are skipped without dropping supported filters', async () => {
  const { parseAmenities } = await import('../dist/fynway.js');
  const params = new URLSearchParams('amenities=oldKey:yes,wifi:yes');
  assert.deepEqual(parseAmenities(params, true), {
    value: { wifi: 'yes' },
    invalid: true,
  });
  assert.deepEqual(parseAmenities(params, false), {
    value: undefined,
    invalid: true,
  });
});
