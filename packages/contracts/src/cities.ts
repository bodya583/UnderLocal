import { z } from 'zod';
import type { Point } from './models.js';

// This pair is for isolated local map and catalogue exercises only.
// Bounds are half-open: a shared eastern/northern edge belongs to the next area.
export const cityId = z.enum(['zhytomyr', 'test-east']);
export type CityId = z.infer<typeof cityId>;
export type City = {
  id: CityId;
  names: { uk: string; en: string };
  zone: 'Europe/Kyiv';
  viewport: { center: Point; zoom: number };
  bounds: { west: number; east: number; south: number; north: number };
};
export const pilot: CityId = 'zhytomyr';
export const cities: Record<CityId, City> = {
  zhytomyr: {
    id: pilot,
    names: { uk: 'Житомир', en: 'Zhytomyr' },
    zone: 'Europe/Kyiv',
    viewport: { center: { lat: 50.25465, lng: 28.65867 }, zoom: 13.35 },
    bounds: { west: 28.51, east: 28.75, south: 50.2, north: 50.33 },
  },
  'test-east': {
    id: 'test-east',
    names: { uk: 'Тестове місто', en: 'Test city' },
    zone: 'Europe/Kyiv',
    viewport: { center: { lat: 50.26, lng: 28.77 }, zoom: 14 },
    bounds: { west: 28.75, east: 28.79, south: 50.24, north: 50.28 },
  },
};
export function withinCity(id: CityId, p: Point) {
  const { west, east, south, north } = cities[id].bounds;
  return p.lng >= west && p.lng < east && p.lat >= south && p.lat < north;
}
