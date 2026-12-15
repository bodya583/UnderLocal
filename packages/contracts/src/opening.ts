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
export function opening(
  p: Pick<PlaceDetail, 'hours' | 'temporaryClosed'>,
  at: number,
) {
  if (p.temporaryClosed) return 'temporary';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      timeZone: 'Europe/Kyiv',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(at);
    const part = (name: string) => parts.find((p) => p.type === name)?.value;
    const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(
      part('weekday')!,
    );
    const time = part('hour') + ':' + part('minute');
    const today = p.hours.find((d) => d.weekday === day + 1)!;
    const before = p.hours.find((d) => d.weekday === (day || 7))!;
    if (
      today.intervals.some(
        (i) => time >= i.start && (i.endDayOffset || time < i.end),
      ) ||
      before.intervals.some((i) => i.endDayOffset && time < i.end)
    )
      return 'opened';
    return today.state === 'unknown' || before.state === 'unknown'
      ? 'hourShort'
      : 'closed';
  } catch {
    return 'hourShort';
  }
}
