import test from 'node:test';
import assert from 'node:assert/strict';
import { trailDraft, itinerary } from '../dist/fynway.js';
import { fixtureId } from '../dist/demo.js';

test('reviewed order survives a withdrawal, but hidden stops never reach a guest', () => {
  const [a, b, c] = [1, 2, 3].map(fixtureId);
  const draft = { theme: 'pause', orderedPlaceIds: [c, a, b] };
  assert.equal(
    trailDraft.safeParse({ ...draft, orderedPlaceIds: [c, a, c] }).success,
    false,
  );
  const checkedAt = '2026-12-15T12:00:00.000Z';
  const now = Date.parse(checkedAt);
  const release = {
    ...draft,
    id: fixtureId(9),
    revision: 2,
    checkedAt,
    stamps: ['3', '1', '2'],
  };
  const label = { lang: 'uk', original: 'Заклад', translation: null };
  const pool = new Map(
    [a, b, c].map((id, i) => [
      id,
      {
        id,
        stamp: String(i + 1),
        name: label,
        address: label,
        point: { lat: 50.25, lng: 28.65 },
        menuAt: '2026-11-01T00:00:00Z',
        menuKind: 'structured',
      },
    ]),
  );
  pool.delete(a);
  const trail = itinerary(release, pool, now);
  assert.deepEqual(
    trail.stops.map((p) => p?.id),
    [c, undefined, b],
  );
  assert.equal(trail.stops[0].menu, 'stale');
  assert.equal(JSON.stringify(trail).includes(a), false);
  assert.equal(JSON.stringify(trail).includes('stamp'), false);
  pool.get(c).stamp = '4';
  assert.equal(itinerary(release, pool, now), null);
});
