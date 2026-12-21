import { isDeepStrictEqual } from 'node:util';
import type { PoolClient } from 'pg';
import {
  calendarDraft,
  type CalendarDraft,
  type Draft,
} from '@underlocal/contracts/editor';
import {
  calendarIssue,
  kyivMinute,
  shiftDate,
  noticeState,
  type Calendar,
} from '@underlocal/contracts/fynway';
import { mode, Fault } from './db.ts';

export const calendarEnabled =
  mode === 'demo' && process.env.FYNWAY_CALENDAR === '1';
export const emptyCalendar = (): CalendarDraft => ({
  overrides: [],
  notices: [],
});
const reject = (code: string): never => {
  throw new Fault(422, 'VALIDATION', [{ path: 'calendar', code }]);
};

export async function validateCalendar(
  db: PoolClient,
  id: string,
  d: Draft,
  old: Draft | undefined,
  submitting: boolean,
  changed: boolean,
  now = Date.now(),
) {
  if (d.calendar !== undefined && (!calendarEnabled || submitting))
    reject('UNKNOWN_FIELD');
  if (submitting) return;
  if (!calendarEnabled) {
    if (old && !changed) {
      const { rows } = await db.query(
        "SELECT r.profile->'calendar' AS saved FROM place p JOIN revision r ON r.id=p.working WHERE p.id=$1 AND r.profile ? 'calendar'",
        [id],
      );
      const stored = rows[0]?.saved;
      if (stored) {
        // A weekly hours edit can conflict with an overnight exception while disabled.
        // Keep the draft but withdraw the conflicting checks until reviewed again.
        if (calendarIssue(stored.overrides, d.hours))
          for (const row of stored.overrides) row.checkedAt = null;
        d.calendar = stored;
      }
    }
    return;
  }
  const next = d.calendar ?? old?.calendar;
  if (!next) return;
  const problem = calendarIssue(next.overrides, d.hours);
  if (problem) reject(problem);
  const previous = [
    ...(old?.calendar?.overrides ?? []),
    ...(old?.calendar?.notices ?? []),
  ];
  for (const row of [...next.overrides, ...next.notices]) {
    if (!row.checkedAt) continue;
    if (changed || ('cancelled' in row && row.cancelled)) {
      row.checkedAt = null;
      continue;
    }
    if (previous.some((prev) => isDeepStrictEqual(prev, row))) continue;
    if (previous.some((prev) => prev.checkedAt === row.checkedAt))
      reject('UNVERIFIED');
    if (Date.parse(row.checkedAt) > now + 60000) reject('RANGE');
    row.checkedAt = new Date(now).toISOString();
  }
  d.calendar = next;
}
export function reviewCalendar(
  value: CalendarDraft | undefined,
  now = Date.now(),
) {
  if (!value || !calendarEnabled) return;
  const day = kyivMinute(now)?.slice(0, 10);
  if (
    !day ||
    value.overrides.some((v) => v.date >= shiftDate(day, -1) && !v.checkedAt) ||
    value.notices.some(
      (v) =>
        !v.checkedAt && ['active', 'upcoming'].includes(noticeState(v, now)),
    )
  )
    reject('UNVERIFIED');
}

export function publicCalendar(
  raw: unknown,
  now: number,
  withNotices: boolean,
): Calendar {
  const result: Calendar = { overrides: [], notices: [] };
  const local = kyivMinute(now);
  if (!local || !raw) return result;
  const parsed = calendarDraft.safeParse(raw);
  if (!parsed.success) return result;
  const yesterday = shiftDate(local.slice(0, 10), -1);
  // Yesterday's record can also suppress an ordinary overnight tail.
  for (const d of parsed.data.overrides) {
    if (!d.checkedAt || Date.parse(d.checkedAt) > now || d.date < yesterday)
      continue;
    result.overrides.push({
      date: d.date,
      state: d.state,
      intervals: d.intervals,
      checkedAt: d.checkedAt,
    });
  }
  if (withNotices)
    for (const n of parsed.data.notices) {
      if (
        !n.checkedAt ||
        Date.parse(n.checkedAt) > now ||
        n.cancelled ||
        local >= n.end
      )
        continue;
      result.notices.push({
        kind: n.kind,
        title: n.title,
        terms: n.terms,
        start: n.start,
        end: n.end,
        checkedAt: n.checkedAt,
      });
    }
  return result;
}
