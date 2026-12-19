import test from 'node:test';
import assert from 'node:assert/strict';
import {
  opening,
  kyivInstant,
  calendarIssue,
  noticeState,
  searchPublished,
  searchSchema,
} from '../dist/fynway.js';
import { publishedFixtures } from '../dist/demo.js';

test('Kyiv exceptions, late service, DST and end-exclusive announcements', () => {
  const p = publishedFixtures()[0].place;
  p.calendar = { overrides: [], notices: [] };
  const at = (local) => opening(p, kyivInstant(local));
  const checkedAt = '2026-12-10T00:00:00.000Z';
  const slot = { start: '21:00', end: '02:00', endDayOffset: 1 };
  p.hours[6] = { weekday: 7, state: 'intervals', intervals: [slot] };
  const monday = {
    date: '2026-12-14',
    state: 'closed',
    intervals: [],
    checkedAt,
  };
  p.calendar.overrides = [monday];
  assert.equal(at('2026-12-13T23:59'), 'opened');
  assert.equal(at('2026-12-14T00:00'), 'closed');
  p.calendar.overrides = [];
  assert.equal(at('2026-12-14T00:00'), 'opened');
  const early = {
    ...monday,
    state: 'intervals',
    intervals: [{ start: '08:00', end: '12:30', endDayOffset: 0 }],
  };
  p.calendar.overrides = [early];
  assert.equal(at('2026-12-14T12:29'), 'opened');
  assert.equal(at('2026-12-14T12:30'), 'closed');
  assert.equal(calendarIssue([early, monday]), 'OVERLAP');
  assert.equal(
    calendarIssue([
      { ...early, intervals: [...early.intervals, ...early.intervals] },
    ]),
    'OVERLAP',
  );
  assert.equal(kyivInstant('2026-03-29T03:30'), null);
  assert.equal(kyivInstant('2026-10-25T03:30'), null);
  const offer = { start: '2026-12-14T10:00', end: '2026-12-14T11:00' };
  const start = kyivInstant(offer.start);
  assert.equal(noticeState(offer, start - 1), 'upcoming');
  assert.equal(noticeState(offer, start), 'active');
  assert.equal(noticeState(offer, start + 3600000), 'expired');
  assert.equal(noticeState({ ...offer, cancelled: true }, start), 'cancelled');
  const late = () =>
    searchPublished(
      [p],
      searchSchema.parse({ lateOpen: true }),
      'demo',
      '1',
      undefined,
      start,
    ).meta.total;
  assert.equal(late(), 0);
  p.calendar.overrides = [{ ...early, intervals: [slot] }];
  assert.equal(late(), 1);
  p.temporaryClosed = true;
  assert.equal(late(), 0);
  p.temporaryClosed = false;
  p.calendar.overrides = [{ ...monday, state: 'unknown' }];
  assert.equal(at('2026-12-14T12:00'), 'hourShort');
  assert.equal(late(), 0);
});
