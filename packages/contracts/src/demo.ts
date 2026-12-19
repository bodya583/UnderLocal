// Opt-in synthetic public records. Never import this entry from a production route.
import {
  categoriesResponse,
  placeResponse,
  menuResponse,
  type Text,
  type Menu,
  type PlaceDetail,
} from './models.js';
import { categories, readSearch, searchPublished } from './search.js';
export const O = { lat: 50.25, lng: 28.65 };
export const T = Date.parse('2026-12-15T10:00:00Z');
export const fixtureId = (id: number) =>
  '00000000-0000-4000-8000-' + String(id).padStart(12, '0');
export const fixtureText = (
  original: string,
  translation: string | null = null,
): Text => ({ original, lang: 'uk', translation });
const checked = '2026-12-14T10:00:00Z';
const meta = { mode: 'demo' } as const;

function published(
  n: number,
  lat: number,
  categoryKeys: string[],
  averageBillMinor: number | null,
  priceMinor: number | null,
) {
  const id = fixtureId(n),
    revisionId = fixtureId(100 + n);
  const verifiedAt =
    n === 3 ? null : n === 2 ? '2026-11-14T10:00:00Z' : checked;
  const kind = n === 3 ? 'none' : n === 6 ? 'photo' : 'structured';
  const menu: Menu = {
    placeId: id,
    revisionId,
    kind,
    verifiedAt,
    currency: 'UAH',
    photo:
      n === 6
        ? {
            assetKey: 'fixture-menu',
            alt: fixtureText('Тестове меню F6', 'Test menu F6'),
          }
        : null,
    sections:
      kind !== 'structured'
        ? []
        : [
            {
              id: fixtureId(200 + n),
              title: fixtureText('Розділ F' + n, 'Section F' + n),
              items: [
                {
                  id: fixtureId(300 + n),
                  name: fixtureText('Страва F' + n),
                  portion: null,
                  description: null,
                  priceMinor,
                  photo: null,
                },
              ],
            },
          ],
  };
  const place: PlaceDetail = {
    id,
    revisionId,
    name: fixtureText('Тест F' + n, n === 1 ? 'Test F1' : null),
    address: fixtureText('Умовна точка F' + n),
    categoryKeys,
    averageBillMinor,
    currency: 'UAH',
    point: { lat, lng: O.lng },
    distanceMeters: null,
    temporaryClosed: n === 4,
    menuKind: kind,
    checks: {
      profileAt: checked,
      billAt: averageBillMinor === null ? null : checked,
      hoursAt: n === 3 ? null : checked,
      menuAt: verifiedAt,
    },
    hours: Array.from({ length: 7 }, (_, i) => ({
      weekday: i + 1,
      state: n === 3 ? 'unknown' : i >= 5 ? 'closed' : 'intervals',
      intervals:
        n === 3 || i >= 5
          ? []
          : [{ start: '09:00', end: '18:00', endDayOffset: 0 }],
    })),
    zone: 'Europe/Kyiv',
    photos: [],
    description: null,
    kind: null,
    publicPhone: null,
    website: null,
    publishedAt: checked,
  };
  return {
    place: placeResponse.parse({ data: place, meta }).data,
    menu: menuResponse.parse({ data: menu, meta }).data,
  };
}
export function publishedFixtures() {
  return [
    published(1, 50.25, ['coffee', 'lunch'], 20000, 12345),
    published(2, 50.254, ['coffee'], 20001, 1000),
    published(3, 50.256, ['coffee', 'dessert'], null, null),
    published(4, 50.27, ['lunch'], 15000, null),
    published(6, 50.25, ['coffee'], 25000, null),
  ];
}
export function publicDemo(now: () => number = () => T) {
  const records = publishedFixtures();
  const missing = () => ({
    error: { code: 'NOT_FOUND' as const, requestId: crypto.randomUUID() },
  });
  return {
    now,
    categories: categoriesResponse.parse({ data: categories, meta }).data,
    search(input: unknown) {
      const parsed = readSearch(input);
      if ('error' in parsed) return parsed;
      return searchPublished(
        records.map(({ place, menu }) => ({
          ...place,
          menuItems: menu.sections.flatMap((section) => section.items),
        })),
        parsed.data,
        'demo',
        'fixture-1',
      );
    },
    place(id: string) {
      const record = records.find((r) => r.place.id === id);
      return record
        ? placeResponse.parse({ data: record.place, meta })
        : missing();
    },
    menu(id: string) {
      const record = records.find((r) => r.place.id === id);
      return record
        ? menuResponse.parse({ data: record.menu, meta })
        : missing();
    },
  };
}
