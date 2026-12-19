import { z } from 'zod';
import { kyivMinute, shiftDate } from './calendar.js';

export const activityDays = 28;
export const activityMinimum = 5;
// The pilot accepts only the existing, synthetic db:showcase namespace.
export const activityVenue = z
  .string()
  .regex(/^10000000-0000-4000-8000-\d{12}$/);
export const activityConsent = z.strictObject({ consent: z.literal(true) });
export const activityEvent = z.strictObject({
  placeId: activityVenue,
  kind: z.enum(['profile', 'menu', 'directions']),
});
export type ActivityKind = z.infer<typeof activityEvent>['kind'];
const counter = z.union([z.literal(0), z.int().min(activityMinimum), z.null()]);
const counts = z.strictObject({
  profile: counter,
  menu: counter,
  directions: counter,
});
export const activityReport = z.strictObject({
  collecting: z.boolean(),
  days: z
    .array(z.strictObject({ day: z.iso.date(), counts: counts.nullable() }))
    .length(activityDays),
});
export type ActivityReport = z.infer<typeof activityReport>;
export function visibleCounts(raw: Record<ActivityKind, number>) {
  const hide = (value: number) =>
    value > 0 && value < activityMinimum ? null : value;
  return counts.parse({
    profile: hide(raw.profile),
    menu: hide(raw.menu),
    directions: hide(raw.directions),
  });
}

export function activityWindow(now: number) {
  const today = kyivMinute(now)?.slice(0, 10);
  if (!today) throw Error('Kyiv date unavailable');
  const days = Array.from({ length: activityDays }, (_, i) =>
    shiftDate(today, -i - 1),
  );
  return { today, days, oldest: days[days.length - 1] };
}
