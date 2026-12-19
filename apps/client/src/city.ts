import {
  cities,
  cityId,
  pilot,
  type CityId,
} from '@underlocal/contracts/fynway';

export const multiCity = !!document.querySelector(
  'meta[name="fynway-cities"][content="local"]',
);
const route = ['/', '/explore', '/saved'].includes(location.pathname);
const ids = route ? new URLSearchParams(location.search).getAll('city') : [];
const parsed = cityId.safeParse(ids[0]);
export const staleCity =
  ids.length > 0 &&
  (ids.length !== 1 ||
    !parsed.success ||
    (!multiCity && parsed.data !== pilot));
export const explicitCity = multiCity && ids.length > 0;
export const selectedCity =
  cities[parsed.success && multiCity ? parsed.data : pilot];

// A new document resets map camera, location requests, scroll, selection and
// in-flight requests together. Never carry coordinates, a radius or a place.
export function switchCity(id: CityId, results: boolean) {
  const params = new URLSearchParams({ city: id });
  const existing = new URLSearchParams(location.search);
  if (results) {
    for (const key of [
      'view',
      'category',
      'categories',
      'averageBillMinMinor',
      'averageBillMaxMinor',
      'amenities',
      'include',
      'exclude',
      'lateOpen',
      'stationFood',
    ]) {
      const value = existing.get(key);
      if (value) params.set(key, value);
    }
  } else params.set('quick', '1');
  location.replace((results ? '/explore' : '/') + '?' + params);
}
export function scopedUrl(url: string) {
  if (!multiCity || !/^\/(?:explore|saved)?(?:\?|$)/.test(url)) return url;
  return url + (url.includes('?') ? '&' : '?') + 'city=' + selectedCity.id;
}
