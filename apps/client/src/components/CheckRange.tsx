import type { Venue } from '@underlocal/contracts';

export function checkRange({ checkMin, checkMax }: Venue): string {
  if (checkMin === null && checkMax === null) return 'Чек невідомий';
  if (checkMin !== null && checkMax !== null)
    return checkMin === checkMax
      ? `${checkMin} грн`
      : `${checkMin}–${checkMax} грн`;
  return checkMin !== null ? `від ${checkMin} грн` : `до ${checkMax} грн`;
}

export function CheckRange({ venue }: { venue: Venue }) {
  return <span>{checkRange(venue)}</span>;
}
