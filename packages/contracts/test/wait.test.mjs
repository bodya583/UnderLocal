import test from 'node:test';
import assert from 'node:assert/strict';
import {
  waitCommand,
  waitWindowMs,
  observationTime,
  remainingWaitMs,
} from '../dist/wait.js';

test('a reported zero is explicit, source and expiry are server-only', () => {
  const command = {
    action: 'report',
    minutes: 0,
    observedAt: 'now',
    expectedVersion: 0,
    placeVersion: 1,
  };
  assert.ok(waitCommand.safeParse(command).success);
  for (const change of [
    { minutes: -1 },
    { minutes: 121 },
    { minutes: 1.5 },
    { minutes: null },
    { minutes: undefined },
    { source: 'venue' },
    { expiresAt: '2030-01-01T00:00:00Z' },
  ])
    assert.equal(
      waitCommand.safeParse({ ...command, ...change }).success,
      false,
    );
});

test('reject future, expired and out-of-order observations and discount network delay', () => {
  const now = Date.parse('2026-12-19T10:00:00Z');
  const at = (delta) => new Date(now + delta).toISOString();
  assert.equal(observationTime('now', now, null), now);
  assert.equal(observationTime(at(1), now, null), null);
  assert.equal(observationTime(at(-5), now, now - 5), null);
  assert.equal(observationTime(at(-6), now, now - 5), null);
  assert.equal(observationTime(at(-waitWindowMs), now, null), null);
  assert.equal(
    observationTime(at(1 - waitWindowMs), now, null),
    now + 1 - waitWindowMs,
  );
  assert.equal(remainingWaitMs(at(40), at(0), 18), 22);
  assert.equal(remainingWaitMs(at(40), at(0), 41), 0);
});
