import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestion, decision } from '../dist/suggestions.js';
import { fixtureId } from '../dist/demo.js';

test('a price report identifies the exact menu item, revision and venue', () => {
  const price = {
    kind: 'correction',
    field: 'price',
    placeId: fixtureId(1),
    revisionId: fixtureId(101),
    itemId: fixtureId(301),
    priceMinor: 25400,
  };
  assert(suggestion.safeParse(price).success);
  for (const change of [
    { revisionId: undefined },
    { itemId: undefined },
    { placeId: undefined },
    { field: 'hours' },
    { priceMinor: -1 },
    { priceMinor: undefined },
    { actor: 'team' },
  ])
    assert(!suggestion.safeParse({ ...price, ...change }).success);
});
test('only bounded plain text, no links, private contacts or extra keys', () => {
  const place = {
    kind: 'new',
    field: 'branch',
    name: 'Біля парку',
    address: 'вул. Миру, 2',
    lang: 'uk',
  };
  assert(suggestion.safeParse(place).success);
  for (const note of [
    'https://example.com',
    'javascript:alert(1)',
    '<svg onload=alert(1)>',
    'name@example.org',
    '+380 67 001 02 03',
    'а'.repeat(501),
  ])
    assert(!suggestion.safeParse({ ...place, note }).success);
  assert(!suggestion.safeParse({ ...place, placeId: fixtureId(2) }).success);
  assert(!decision.safeParse({ action: 'draft' }).success);
  assert(!decision.safeParse({ action: 'merge', expectedVersion: 1 }).success);
});
