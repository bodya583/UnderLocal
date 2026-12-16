import test from 'node:test';
import assert from 'node:assert/strict';
import {
  publicDemo,
  fixtureId as id,
  O,
  T,
  publishedFixtures,
} from '../dist/demo.js';
import { syntheticSeed } from './seed.mjs';
import { draft, invalidateMovedProfile } from '../dist/private.js';
import {
  readSearch,
  results,
  failure,
  menuResponse,
  searchSchema,
  parsePrice,
  parseRoute,
  serializeRoute,
  toMap,
  fromMap,
  searchPublished,
  freshness,
  hours,
} from '../dist/fynway.js';

const api = publicDemo();
const ids = (input) =>
  results.parse(api.search(input)).data.map((p) => Number(p.id.slice(-2)));
test('S1, S3 and S5 membership, ties and pages', () => {
  assert.deepEqual(ids({}), [1, 2, 3, 4, 6]);
  assert(api.search({}).data.every((p) => p.distanceMeters === null));
  const coffee = { category: 'coffee' };
  assert.deepEqual(ids(coffee), [1, 2, 3, 6]);
  assert.deepEqual(ids({ averageBillMaxMinor: 20000 }), [1, 4]);
  const nearby = { ...coffee, origin: O, radiusMeters: 500 };
  assert.deepEqual(ids(nearby), [1, 6, 2]);
  assert.deepEqual(ids({ ...nearby, radiusMeters: 1000 }), [1, 6, 2, 3]);
  assert.deepEqual(
    api
      .search({ ...nearby, radiusMeters: 1000 })
      .data.map((p) => p.distanceMeters),
    [0, 0, 445, 667],
  );
  for (const q of [' test  f1 ', 'ТЕСТ F1']) assert.deepEqual(ids({ q }), [1]);
  assert.deepEqual(ids({ q: 'ТЕСТ F2' }), [2]);
  for (const q of ['%', '_', '\\']) assert.deepEqual(ids({ q }), []);
  assert.deepEqual(
    [1, 2, 3].map((page) => ids({ ...coffee, page, pageSize: 2 })),
    [[1, 2], [3, 6], []],
  );
});
test('S4 raw distance, strict input, map and safe routes', () => {
  const places = publishedFixtures().map((r) => r.place);
  const filters = searchSchema.parse({
    radiusMeters: 500,
    origin: O,
    q: 'тест',
  });
  for (const [d, total] of [
    [499.99, 5],
    [500, 5],
    [500.01, 0],
  ])
    assert.equal(
      searchPublished(places, filters, 'demo', 'v', () => d).meta.total,
      total,
    );
  assert.deepEqual(toMap(O), [28.65, 50.25]);
  assert.deepEqual(fromMap(toMap(O)), O);
  for (const bad of [
    { category: 'x' },
    { openNow: true },
    { origin: { lat: 91, lng: 5 } },
    { page: 0 },
    { averageBillMaxMinor: 0 },
    { radiusMeters: 5500, origin: O },
  ])
    failure.parse(readSearch(bad));
  assert.equal(
    readSearch({ radiusMeters: 501, origin: O }).error.fields[0].code,
    'STEP',
  );
  const url = serializeRoute({ view: 'list', selected: id(1), filters });
  assert.equal(url, '/explore?view=list&radiusMeters=500&selected=' + id(1));
  const parsed = parseRoute(url.split('?')[1]);
  assert.equal(parsed.pending, true);
  assert.equal(serializeRoute(parsed), url);
  assert.deepEqual(
    parseRoute(
      'q=abc&lat=50&view=a&category=coffee&category=lunch&radiusMeters=501',
    ).invalid.sort(),
    ['category', 'radiusMeters', 'view'],
  );
  assert.deepEqual(
    ['123,45', '123.45', '1.111', '-1', '21474836.48', '0'].map(parsePrice),
    [12345, 12345, null, null, null, 0],
  );
});
test('S6 and A7 fixed revisions, menu gaps, no private fields', () => {
  assert.throws(() => syntheticSeed('live'));
  const rows = syntheticSeed('demo');
  assert.equal(rows.length, 6);
  assert.equal(rows[5].working.data.averageBillMinor, 10000);
  assert.equal(api.place(id(6)).data.averageBillMinor, 25000);
  assert.equal(api.menu(id(6)).data.kind, 'photo');
  assert.equal(api.menu(id(3)).data.kind, 'none');
  assert.equal(api.menu(id(4)).data.sections[0].items[0].priceMinor, null);
  assert.equal(
    menuResponse.parse(api.menu(id(1))).data.sections[0].items[0].priceMinor,
    12345,
  );
  for (const n of [5, 999])
    for (const method of ['place', 'menu'])
      assert.equal(api[method](id(n)).error.code, 'NOT_FOUND');
  for (const row of rows) {
    const output = JSON.stringify([
      api.search({}),
      api.place(row.id),
      api.menu(row.id),
    ]);
    assert.doesNotMatch(output, /sources|private-|Редакція|Тест F5|working/);
  }
  assert.throws(() =>
    draft.parse({ name: rows[0].working.data.name, role: 'team' }),
  );
  const old = rows[0].working.data;
  assert.equal(
    invalidateMovedProfile(old, { ...old, point: { lat: 51, lng: 29 } })
      .sources[0].checkedAt,
    null,
  );
  assert(old.sources[0].checkedAt);
});
test('H3 clock, freshness and Sunday spill', () => {
  assert.equal(freshness(api.menu(id(2)).data.verifiedAt, T), 'stale');
  const at = new Date(T - 30 * 86400000).toISOString();
  assert.equal(freshness(at, T), 'checked');
  assert.equal(freshness(at, T + 1000), 'stale');
  const week = api.place(id(1)).data.hours;
  week[6] = {
    weekday: 7,
    state: 'intervals',
    intervals: [{ start: '22:00', end: '02:00', endDayOffset: 1 }],
  };
  hours.parse(week);
  week[0].intervals[0].start = '01:00';
  assert.throws(() => hours.parse(week));
});
