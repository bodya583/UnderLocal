import test from 'node:test';
import assert from 'node:assert/strict';
import { offlineCard } from '../dist/models.js';
import { fixtureId } from '../dist/demo.js';

test('offline copies contain only short-lived display fields', () => {
  const label = { original: 'Кав’ярня', lang: 'uk', translation: null };
  const card = {
    id: fixtureId(2),
    name: label,
    address: label,
    averageBillMinor: 12345,
    fetchedAt: '2026-12-16T08:00:00Z',
    expiresAt: '2026-12-17T08:00:00Z',
  };
  assert.deepEqual(offlineCard.parse(card), card);
  for (const extra of [
    { point: {} },
    { csrf: 'x' },
    { hours: [] },
    { photos: [] },
    { temporaryClosed: false },
    { expiresAt: card.fetchedAt },
    { expiresAt: '2026-12-17T08:00:01Z' },
  ])
    assert.equal(offlineCard.safeParse({ ...card, ...extra }).success, false);
});
