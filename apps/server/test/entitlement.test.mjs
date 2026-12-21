import test from 'node:test';
import assert from 'node:assert/strict';
import {
  simulationCommand,
  simulationReading,
} from '@underlocal/contracts/subscription';
import { reconcile, reading } from '../dist/entitlement.js';

const clock = new Date('2026-12-19T08:00:00Z');
const event = (action, cycle = 1) => ({ action, cycle });
const apply = (previous, cmd, now = clock) => {
  const change = reconcile(previous, now, cmd);
  assert.ok(!change.error);
  const response = simulationReading.parse(reading(change, now));
  assert.equal(!!response.preview, change.period?.status === 'active');
  return change;
};
const pending = apply(null, event('begin')).period;
const active = apply(pending, event('confirm')).period;

test('confirmation retry cannot extend a cycle, override a withdrawal or reopen an older cycle', () => {
  assert.equal(apply(active, event('begin')).result, 'ignored');
  const replay = apply(active, event('confirm'), new Date(+clock + 60000));
  assert.equal(replay.result, 'ignored');
  assert.deepEqual(replay.period, active);
  for (const cmd of ['cancel', 'revoke', 'expire']) {
    const early = apply(pending, event(cmd)).period;
    const normal = apply(active, event(cmd)).period;
    assert.deepEqual(apply(early, event('confirm')).period, normal);
    assert.equal(apply(normal, event(cmd)).result, 'ignored');
    const next = apply(normal, event('begin', 2)).period;
    assert.deepEqual(apply(next, event('confirm')).period, next);
    assert.deepEqual(apply(next, event('cancel')).period, next);
  }
});
test('a lost confirmation or service outage grants nothing after the deadline', () => {
  assert.equal(
    reconcile(pending, clock, event('outage')).error,
    'SIMULATED_OUTAGE',
  );
  assert.deepEqual(apply(pending, event('confirm')).period, active);
  assert.equal(
    apply(active, undefined, new Date(+active.endsAt - 1)).period.status,
    'active',
  );
  assert.equal(
    apply(active, undefined, active.endsAt).period.status,
    'expired',
  );
  assert.equal(
    apply(pending, event('confirm'), pending.endsAt).period.status,
    'expired',
  );
  assert.equal(
    apply(active, event('confirm'), active.endsAt).result,
    'ignored',
  );
});
test('malformed commands, skipped cycles and unauthorized previews cannot change access', () => {
  for (const cmd of [
    { ...event('begin'), endsAt: clock },
    event('confirm', 0),
    event('publish'),
    { ...event('confirm'), tester: 'other' },
  ])
    assert.equal(simulationCommand.safeParse(cmd).success, false);
  assert.equal(
    reconcile(active, clock, event('begin', 2)).error,
    'INVALID_CYCLE',
  );
  assert.equal(reconcile(null, clock, event('confirm')).error, 'INVALID_CYCLE');
  const status = reading(apply(pending), clock);
  assert.equal(
    simulationReading.safeParse({
      ...status,
      preview: reading(apply(active), clock).preview,
    }).success,
    false,
  );
});
