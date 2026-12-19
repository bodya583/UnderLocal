import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedFixtures } from '../dist/demo.js';
import {
  detail,
  opening,
  readSearch,
  searchPublished,
} from '../dist/fynway.js';

test('counter identity survives list, radius and budget filters without inheriting host hours', () => {
  const source = publishedFixtures()[0].place;
  const counter = {
    kind: 'station-food',
    host: {
      name: {
        original: 'Вигадана АЗС',
        lang: 'uk',
        translation: 'Sample station',
      },
      nonstop: true,
      checkedAt: '2026-12-15T00:00:00.000Z',
    },
  };
  const food = detail.parse({ ...source, counter });
  const at = Date.parse('2026-12-15T20:00:00Z');
  const search = (budget) =>
    searchPublished(
      [food, publishedFixtures()[1].place],
      readSearch({
        stationFood: true,
        origin: food.point,
        radiusMeters: 500,
        averageBillMaxMinor: budget,
      }).data,
      'demo',
      '1',
      undefined,
      at,
    );
  assert.equal(search(30000).meta.total, 1);
  const [match] = search(source.averageBillMinor).data;
  assert.equal(match.counter.kind, 'station-food');
  assert.equal(match.distanceMeters, 0);
  assert.equal(search(15000).meta.total, 0);
  assert.equal(opening(food, at), 'closed');
  assert.equal(food.counter.host.nonstop, true);
  assert.equal(
    detail.safeParse({
      ...food,
      counter: { ...counter, host: { ...counter.host, note: 'internal' } },
    }).success,
    false,
  );
  assert.ok(
    detail.safeParse({ ...food, counter: { kind: 'station-food' } }).success,
  );
});
