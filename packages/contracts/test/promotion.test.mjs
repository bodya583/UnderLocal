import test from 'node:test';
import assert from 'node:assert/strict';
import {
  campaignCommand,
  campaignPeriod,
  disclosure,
  promotionReading,
  promotionScope,
} from '../dist/promotion.js';
const placeId = '10000000-0000-4000-8000-000000000013';
const slot = {
  placeId,
  disclosure,
  creative: 'menu-v1',
  start: '2026-12-19T10:00:00.000Z',
  end: '2026-12-20T10:00:00.000Z',
};

test('a paid slot requires disclosure, a showcase target and an unexpired interval', () => {
  const read = (serverNow, fields = {}) =>
    promotionReading.safeParse({ serverNow, slot: { ...slot, ...fields } })
      .success;
  assert.ok(read(slot.start));
  assert.equal(read(slot.end), false);
  assert.equal(read(slot.start, { disclosure: undefined }), false);
  assert.equal(
    read(slot.start, { placeId: '00000000-0000-4000-8000-000000000001' }),
    false,
  );
  const scope = { placeIds: [placeId], catalogVersion: '3-2026-12-19' };
  assert.ok(promotionScope.safeParse(scope).success);
  assert.equal(
    promotionScope.safeParse({ ...scope, origin: {} }).success,
    false,
  );
});
test('submission and independent review are distinct, periods are bounded in Kyiv time', () => {
  const cmd = {
    expectedVersion: 0,
    placeVersion: 1,
    action: 'submit',
    creative: slot.creative,
    disclosure,
    start: '2026-12-19T12:00',
    end: '2026-12-20T12:00',
  };
  const now = Date.parse(slot.start);
  assert.ok(campaignCommand.safeParse(cmd).success);
  assert.equal(
    campaignCommand.safeParse({ ...cmd, disclosure: undefined }).success,
    false,
  );
  assert.equal(
    campaignCommand.safeParse({ ...cmd, reviewed: true }).success,
    false,
  );
  assert.equal(
    campaignCommand.safeParse({
      expectedVersion: 1,
      placeVersion: 1,
      action: 'approve',
    }).success,
    false,
  );
  assert.equal(
    campaignPeriod(cmd.start, cmd.end, now)?.from.toISOString(),
    slot.start,
  );
  assert.equal(campaignPeriod(cmd.start, '2026-12-29T12:00', now), null);
  assert.equal(campaignPeriod(cmd.start, cmd.end, Date.parse(slot.end)), null);
});
