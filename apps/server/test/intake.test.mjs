import test from 'node:test';
import assert from 'node:assert/strict';
import { draft } from '@underlocal/contracts/editor';
import {
  pilot,
  withinCity,
  uuid,
  categories,
  normalize,
} from '@underlocal/contracts/fynway';
import { leads } from '../dist/zhytomyr.js';

test('Zhytomyr leads are unique, unverified drafts and do not infer a bill from menu prices', () => {
  const ids = new Set(),
    locations = new Set();
  for (const entry of leads) {
    const value = draft.parse(entry.draft);
    ids.add(uuid.parse(entry.id));
    locations.add(
      normalize(value.name.original + ' ' + value.address.original),
    );
    assert(value.website && new URL(value.website).protocol === 'https:');
    assert(
      value.categoryKeys?.length &&
        value.categoryKeys.every((k) => categories.some((c) => c.key === k)),
    );
    if (value.point) assert(withinCity(pilot, value.point));
    assert.equal(value.sources?.length ?? 0, 0);
    assert.equal(value.photos?.length ?? 0, 0);
    assert.equal(value.averageBillMinor ?? null, null);
    assert(entry.note.uk && entry.note.en);
  }
  assert(ids.size > 0);
  assert.equal(ids.size, leads.length);
  assert.equal(locations.size, leads.length);
});
