import test from 'node:test';
import assert from 'node:assert/strict';
import { opening, directions, freshness } from '../dist/fynway.js';
import { publishedFixtures } from '../dist/demo.js';
test('Kyiv boundaries, unknown, split and overnight service, summer and winter', () => {
  const [{ place: p }, , { place: unknown }, { place: temporary }] =
    publishedFixtures();
  const at = (time, place = p) => opening(place, Date.parse(time + 'Z'));
  assert.equal(at('2026-12-15T07:00'), 'opened');
  assert.equal(at('2026-12-15T16:00'), 'closed');
  assert.equal(at('2026-07-07T06:00'), 'opened');
  assert.equal(at('2026-07-07T06:00', unknown), 'hourShort');
  assert.equal(at('2026-07-07T06:00', temporary), 'temporary');
  p.hours[6] = {
    weekday: 7,
    state: 'intervals',
    intervals: [{ start: '23:00', end: '01:00', endDayOffset: 1 }],
  };
  assert.equal(at('2026-12-13T22:59'), 'opened');
  assert.equal(at('2026-12-13T23:00'), 'closed');
  p.hours[0].intervals.push({ start: '20:00', end: '22:00', endDayOffset: 0 });
  assert.equal(at('2026-12-14T18:00'), 'opened');
  assert.equal(at('2026-12-14T17:00'), 'closed');
  const date = '2026-12-01T00:00:00Z';
  assert.equal(freshness(date, Date.parse(date) + 2592000000), 'checked');
  assert.equal(freshness(date, Date.parse(date) + 2592000001), 'stale');
  assert.equal(freshness(null, 0), 'unknown');
  assert.equal(directions(p.point, 'demo'), null);
  assert.equal(
    directions(p.point, 'live'),
    'https://www.google.com/maps/dir/?api=1&destination=50.25%2C28.65',
  );
});
