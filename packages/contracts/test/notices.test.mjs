import test from 'node:test';
import assert from 'node:assert/strict';
import {
  noticeCommand,
  noticeReply,
  canNotify,
  noticeDay,
} from '../dist/notices.js';

test('device consent and payload are closed to endpoints and private fields', () => {
  const action = {
    action: 'subscribe',
    consent: true,
    lang: 'uk',
    topic: 'coffee',
  };
  assert.ok(noticeCommand.safeParse(action).success);
  for (const change of [
    { consent: false },
    { topic: 'ads' },
    { lang: 'ua' },
    { endpoint: 'https://example.invalid' },
    { origin: { lat: 0, lng: 0 } },
  ])
    assert.equal(
      noticeCommand.safeParse({ ...action, ...change }).success,
      false,
    );
  const expires = '2026-12-20T09:10:00.000Z';
  const delivery = {
    id: '10000000-0000-4000-8000-000000000013',
    lang: 'en',
    expires,
  };
  const state = { status: 'active', lang: 'en', topic: 'catalogue', expires };
  assert.ok(noticeReply.safeParse({ state, delivery }).success);
  assert.equal(
    noticeReply.safeParse({
      state,
      delivery: { ...delivery, url: 'https://example.invalid' },
    }).success,
    false,
  );
});
test('quiet hours follow Kyiv in winter and summer, 24 hour cap and expiry are strict', () => {
  for (const [date, start] of [
    ['2026-12-19', 7],
    ['2026-07-19', 6],
  ]) {
    const nine = Date.parse(date + 'T0' + start + ':00:00Z'),
      end = nine + noticeDay;
    assert.equal(canNotify(nine - 1, null, end), false);
    assert.equal(canNotify(nine, null, end), true);
    assert.equal(canNotify(nine, nine - noticeDay + 1, end), false);
    assert.equal(canNotify(nine, nine - noticeDay, end), true);
    assert.equal(canNotify(nine, null, nine), false);
    assert.equal(canNotify(nine + noticeDay / 2, null, end), false);
  }
});
