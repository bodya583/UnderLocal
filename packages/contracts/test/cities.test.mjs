import test from 'node:test';
import assert from 'node:assert/strict';
import { cities, withinCity, cityId } from '../dist/cities.js';
import { readSearch, searchPublished } from '../dist/search.js';
import { publishedFixtures } from '../dist/demo.js';

test('each pilot viewport belongs to one region, the shared edge has one owner', () => {
  for (const c of Object.values(cities)) {
    assert.ok(withinCity(c.id, c.viewport.center));
    assert.equal(c.zone, 'Europe/Kyiv');
  }
  const point = { lat: 50.26, lng: 28.75 };
  assert.equal(withinCity('zhytomyr', point), false);
  assert.equal(withinCity('test-east', point), true);
  assert.ok(!cityId.safeParse('removed').success);
  assert.ok('error' in readSearch({ cityId: 'removed' }));
  assert.equal(
    readSearch({ cityId: 'test-east', origin: { lat: 50.26, lng: 28.74 } }).data
      .cityId,
    'test-east',
  );
});

test('search excludes unassigned and other-city places before counting', () => {
  const [{ place: first }, { place: second }, { place: unassigned }] =
    publishedFixtures();
  const local = { ...first, cityId: 'zhytomyr' };
  const outside = { ...second, cityId: 'test-east' };
  const search = (cityId) =>
    searchPublished(
      [outside, unassigned, local],
      readSearch({ cityId, pageSize: 1 }).data,
      'demo',
      '1',
    );
  const only = search('zhytomyr');
  assert.equal(only.meta.total, 1);
  assert.equal(only.data[0].id, first.id);
  assert.equal(search('test-east').data[0].id, second.id);
});
