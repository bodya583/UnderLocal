import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activityEvent,
  activityWindow,
  visibleCounts,
  activityReport,
} from '../dist/activity.js';

test('activity payload and output reject unrelated fields and hidden counts', () => {
  const event = {
    kind: 'menu',
    placeId: '10000000-0000-4000-8000-000000000013',
  };
  assert.ok(activityEvent.safeParse(event).success);
  for (const fields of [
    { kind: 'sale' },
    { query: 'private' },
    { guestId: 'guest' },
    { latitude: 1 },
    { day: '2026-01-01' },
    { placeId: '00000000-0000-4000-8000-000000000001' },
  ])
    assert.equal(
      activityEvent.safeParse({ ...event, ...fields }).success,
      false,
    );
  const counts = visibleCounts({ profile: 5, menu: 4, directions: 0 });
  assert.deepEqual(counts, { profile: 5, menu: null, directions: 0 });
  const days = activityWindow(Date.parse('2026-12-19T11:00:00Z')).days.map(
    (day) => ({ day, counts: null }),
  );
  const report = { collecting: false, days };
  assert.ok(activityReport.safeParse(report).success);
  days[0].counts = { ...counts, menu: 1 };
  assert.equal(activityReport.safeParse(report).success, false);
});
test('day rolls over at Kyiv midnight, last 28 completed dates only', () => {
  const before = activityWindow(Date.parse('2026-12-18T21:59:59.999Z'));
  const after = activityWindow(Date.parse('2026-12-18T22:00:00Z'));
  assert.equal(before.today, '2026-12-18');
  assert.equal(after.days[0], before.today);
  assert.equal(after.days.length, 28);
  assert.equal(after.oldest, '2026-11-21');
  assert.equal(
    activityWindow(Date.parse('2026-06-01T21:00:00Z')).today,
    '2026-06-02',
  );
});
