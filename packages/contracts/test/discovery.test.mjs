import assert from 'node:assert/strict';
import test from 'node:test';
import { allMatches, CatalogueChanged, pickMatch } from '../dist/discovery.js';
import { fixtureId, publicDemo, O } from '../dist/demo.js';

const demo = publicDemo();
const filters = {
  q: '',
  category: null,
  origin: null,
  radiusMeters: null,
  averageBillMaxMinor: null,
};
test('all eligible pages are reachable and no partial or mixed set is sampled', async () => {
  const page = (n) => demo.search({ page: n, pageSize: 2 });
  const first = page(1);
  const data = await allMatches(first, page);
  const full = { data, meta: { ...first.meta, hasMore: false } };
  assert.deepEqual(
    data.map((p) => p.id),
    [1, 2, 3, 4, 6].map(fixtureId),
  );
  assert.deepEqual(
    data.map(
      (_, i) => pickMatch(full, filters, undefined, () => i / data.length).id,
    ),
    data.map((p) => p.id),
  );
  const last = pickMatch(full, filters, undefined, () => 0.999);
  assert.equal(last.catalogVersion, first.meta.catalogVersion);
  assert.notEqual(pickMatch(full, filters, last.id, () => 0.999).id, last.id);
  assert.throws(() => pickMatch(first, filters), CatalogueChanged);
  await assert.rejects(
    allMatches(first, async (n) => {
      const next = page(n);
      next.meta.catalogVersion = 'new';
      return next;
    }),
    CatalogueChanged,
  );
  await assert.rejects(
    allMatches(first, async (n) => ({ ...page(n), data: first.data })),
    CatalogueChanged,
  );
});
test('active cap, radius and category survive, single and empty choices do not roll', () => {
  const single = {
    ...filters,
    origin: O,
    radiusMeters: 1000,
    category: 'coffee',
    averageBillMaxMinor: 20000,
  };
  const never = () => assert.fail('unexpected draw');
  const one = pickMatch(demo.search(single), single, fixtureId(1), never);
  assert.equal(one.id, fixtureId(1));
  assert.equal(one.reason.key, 'category');
  const empty = { ...single, averageBillMaxMinor: 5000 };
  assert.equal(pickMatch(demo.search(empty), empty, undefined, never), null);
});
