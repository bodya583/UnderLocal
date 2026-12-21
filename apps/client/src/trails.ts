import { directions, type Point } from '@underlocal/contracts/fynway';
export const trailsEnabled =
  typeof document !== 'undefined' &&
  !!document.querySelector('meta[name="fynway-trails"][content="local"]');
export const trailTitle = { uk: 'Гастромаршрути', en: 'Food trails' };

export type TrailMemory = {
  selected?: string;
  visited: Map<string, Set<string>>;
  returnTo?: { key: string; scroll: number };
  map: boolean;
};

// Same public destination as the place card. No start point or user tracking.
export function placeDirections(point: Point, mode: 'demo' | 'live') {
  return mode === 'live'
    ? directions(point, mode)
    : 'https://www.google.com/maps/dir/?' +
        new URLSearchParams({
          api: '1',
          destination: [point.lat, point.lng].join(','),
        });
}
