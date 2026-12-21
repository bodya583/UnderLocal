import { z } from 'zod';
import type { City } from './cities.js';

const dayMs = 86400000;
const formatters = new Map<City['zone'], Intl.DateTimeFormat>();
export function kyivMinute(at: number, zone: City['zone'] = 'Europe/Kyiv') {
  try {
    let formatter = formatters.get(zone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      formatters.set(zone, formatter);
    }
    const parts = Object.fromEntries(
      formatter.formatToParts(at).map((p) => [p.type, p.value]),
    );
    return (
      parts.year +
      '-' +
      parts.month +
      '-' +
      parts.day +
      'T' +
      parts.hour +
      ':' +
      parts.minute
    );
  } catch {
    return null;
  }
}
export function shiftDate(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00Z') + days * dayMs)
    .toISOString()
    .slice(0, 10);
}
export function weekdayOf(date: string) {
  return new Date(date + 'T00:00Z').getUTCDay() || 7;
}
// Round-trip with the offsets on both sides of the local date. An endpoint
// must identify exactly one instant, including when clocks change.
export function kyivInstant(local: string, zone: City['zone'] = 'Europe/Kyiv') {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const wall = Date.parse(local + 'Z');
  if (!Number.isFinite(wall)) return null;
  const matches = new Set<number>();
  for (const anchor of [wall - dayMs, wall + dayMs]) {
    const seen = kyivMinute(anchor, zone);
    if (!seen) return null;
    const candidate = wall - (Date.parse(seen + 'Z') - anchor);
    if (kyivMinute(candidate, zone) === local) matches.add(candidate);
  }
  return matches.size === 1 ? [...matches][0] : null;
}
export function nextKyivDay(at: number) {
  const day = kyivMinute(at)?.slice(0, 10);
  return day ? kyivInstant(shiftDate(day, 1) + 'T00:00') : null;
}

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const interval = z
  .strictObject({
    start: clock,
    end: clock,
    endDayOffset: z.union([z.literal(0), z.literal(1)]),
  })
  .refine((i) => (i.endDayOffset ? i.end <= i.start : i.end > i.start));
type Slot = z.infer<typeof interval>;
const date = z.iso.date().refine((v) => v >= '2000-01-01' && v < '9999-01-01');
export const specialDay = z.strictObject({
  date,
  state: z.enum(['unknown', 'closed', 'intervals']),
  intervals: z.array(interval).max(8),
  checkedAt: z.iso.datetime(),
});
const content = z.strictObject({
  original: z.string().trim().min(1).max(360),
  lang: z.enum(['uk', 'en']),
  translation: z.string().trim().min(1).max(360).nullable(),
});
export const announcement = z.strictObject({
  kind: z.enum(['offer', 'event']),
  title: content,
  terms: content,
  start: z.string().length(16),
  end: z.string().length(16),
  checkedAt: z.iso.datetime(),
});
export const calendar = z.strictObject({
  overrides: z.array(specialDay).max(60),
  notices: z.array(announcement).max(40),
});
export type Calendar = z.infer<typeof calendar>;
export type SpecialDay = z.infer<typeof specialDay>;
export type Announcement = z.infer<typeof announcement>;
type Day = Pick<SpecialDay, 'date' | 'state' | 'intervals'>;
type WeekDay = { weekday: number; intervals: Slot[]; state: Day['state'] };
type NoticeTime = Pick<Announcement, 'start' | 'end'>;
export function noticeState(
  v: NoticeTime & { cancelled?: boolean },
  now: number,
) {
  if (v.cancelled) return 'cancelled';
  const local = kyivMinute(now);
  if (!local) return 'unknown';
  return local >= v.end ? 'expired' : local < v.start ? 'upcoming' : 'active';
}
export function noticeIssue(v: NoticeTime) {
  if (
    !date.safeParse(v.start.slice(0, 10)).success ||
    !date.safeParse(v.end.slice(0, 10)).success ||
    kyivInstant(v.start) === null ||
    kyivInstant(v.end) === null
  )
    return 'LOCAL_TIME';
  if (v.start >= v.end) return 'RANGE';
}
// A dated record replaces the complete civil day, including any incoming
// overnight service. A normal weekly day still accepts the previous tail.
export function calendarIssue(days: Day[], week: WeekDay[] = []) {
  const dates = new Set(days.map((d) => d.date));
  if (dates.size !== days.length) return 'OVERLAP';
  for (const d of days) {
    if (!date.safeParse(d.date).success) return 'LOCAL_TIME';
    if ((d.state === 'intervals') !== !!d.intervals.length) return 'RANGE';
    const slots = [...d.intervals].sort((a, b) =>
      a.start.localeCompare(b.start),
    );
    const next = shiftDate(d.date, 1);
    const tomorrow = week.find((w) => w.weekday === weekdayOf(next));
    for (let j = 0; j < slots.length; j++) {
      const i = slots[j];
      if (!interval.safeParse(i).success) return 'RANGE';
      if (
        kyivInstant(d.date + 'T' + i.start) === null ||
        kyivInstant((i.endDayOffset ? next : d.date) + 'T' + i.end) === null
      )
        return 'LOCAL_TIME';
      if (slots[j + 1] && (i.endDayOffset || i.end > slots[j + 1].start))
        return 'OVERLAP';
      if (
        i.endDayOffset &&
        !dates.has(next) &&
        tomorrow?.intervals.some((s) => s.start < i.end)
      )
        return 'OVERLAP';
    }
  }
}
export function effectiveHours(
  day: string,
  week: WeekDay[],
  overrides: SpecialDay[],
  checked: boolean,
) {
  const dated = overrides.find((d) => d.date === day);
  if (dated) return { state: dated.state, intervals: dated.intervals };
  const previous = shiftDate(day, -1);
  const own = checked
    ? week.find((d) => d.weekday === weekdayOf(day))
    : undefined;
  const yesterday =
    overrides.find((d) => d.date === previous) ??
    (checked ? week.find((d) => d.weekday === weekdayOf(previous)) : undefined);
  const tail = (yesterday?.intervals ?? [])
    .filter((i) => i.endDayOffset && i.end !== '00:00')
    .map((i) => ({ start: '00:00', end: i.end, endDayOffset: 0 as const }));
  const uncertain = [own, yesterday].some((d) => !d || d.state === 'unknown');
  return {
    state: uncertain ? ('unknown' as const) : (own?.state ?? 'unknown'),
    intervals: [...tail, ...(own?.intervals ?? [])],
  };
}
