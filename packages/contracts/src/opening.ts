import { effectiveHours, kyivMinute } from './calendar.js';
import { point, type PlaceDetail, type Point } from './models.js';
export function directions(destination: Point, mode: 'live' | 'demo') {
  if (mode !== 'live' || !point.safeParse(destination).success) return null;
  return (
    'https://www.google.com/maps/dir/?' +
    new URLSearchParams({
      api: '1',
      destination: [destination.lat, destination.lng].join(','),
    })
  );
}
type Schedule = Pick<PlaceDetail, 'hours' | 'temporaryClosed' | 'calendar'> &
  Partial<Pick<PlaceDetail, 'checks' | 'zone'>>;
export function opening(p: Schedule, at: number) {
  if (p.temporaryClosed) return 'temporary';
  const local = kyivMinute(at, p.zone);
  if (!local) return 'hourShort';
  const checked = !p.calendar || !!p.checks?.hoursAt;
  const today = effectiveHours(
    local.slice(0, 10),
    p.hours,
    p.calendar?.overrides ?? [],
    checked,
  );
  const time = local.slice(11);
  if (
    today.intervals.some(
      (i) => i.start <= time && (i.endDayOffset || time < i.end),
    )
  )
    return 'opened';
  return today.state === 'unknown' ? 'hourShort' : 'closed';
}
