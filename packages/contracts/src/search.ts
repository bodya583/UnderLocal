import { cities, cityId } from './cities.js';
import { opening } from './opening.js';
import { kyivMinute, kyivInstant } from './calendar.js';
import {
  dishCategories,
  searchesMenu,
  normalize,
  matchingItems,
  requirements,
  venueSelection,
  type PublicItem,
} from './dishes.js';
export { normalize };
import { amenitySelection, matchesAmenities } from './amenities.js';
import { features, matchesFeatures } from './features.js';
import { z } from 'zod';
import {
  minor,
  pagination,
  point,
  uuid,
  summary,
  results,
  type Point,
  type PlaceDetail,
  type Failure,
} from './models.js';

export const limits = {
  averageBillMaxMinor: { min: 5000, max: 100000, step: 5000 },
  radiusMeters: { min: 500, max: 5000, step: 250 },
} as const;
const scale = ({ min, max, step }: (typeof limits)[keyof typeof limits]) =>
  z.int().min(min).max(max).multipleOf(step).nullable().default(null);
export const categories = [
  {
    key: 'coffee',
    label: { uk: 'Кава', en: 'Coffee' },
    illustrationKey: 'coffee',
    order: 1,
  },
  {
    key: 'lunch',
    label: { uk: 'Обід', en: 'Lunch' },
    illustrationKey: 'lunch',
    order: 2,
  },
  {
    key: 'dessert',
    label: { uk: 'Десерти', en: 'Desserts' },
    illustrationKey: 'dessert',
    order: 3,
  },
] as const;

export const searchSchema = z
  .strictObject({
    cityId: cityId.optional(),
    dishCategories: dishCategories.optional(),
    dishQuery: z
      .string()
      .transform(normalize)
      .pipe(z.string().max(80))
      .optional(),
    itemPriceMaxMinor: minor.nullable().optional(),
    dishRequirements: requirements.optional(),
    amenities: amenitySelection.optional(),
    lateOpen: z.literal(true).optional(),
    openAt: z
      .string()
      .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    stationFood: z.literal(true).optional(),
    include: features.optional(),
    exclude: features.optional(),
    q: z.string().transform(normalize).pipe(z.string().max(80)).default(''),
    category: z
      .enum(categories.map((c) => c.key))
      .nullable()
      .default(null),
    averageBillMaxMinor: scale(limits.averageBillMaxMinor),
    radiusMeters: scale(limits.radiusMeters),
    origin: point.nullable().default(null),
    page: pagination.page.default(1),
    pageSize: pagination.pageSize.default(50),
  })
  .refine((s) => !(s.lateOpen && s.openAt), { path: ['openAt'] })
  .refine((s) => !s.dishCategories || searchesMenu(s), {
    path: ['dishCategories'],
    message: 'DISH_REQUIRED',
  })
  .refine((s) => !s.include?.some((k) => s.exclude?.includes(k)), {
    path: ['exclude'],
    message: 'CONFLICT',
  })
  .refine((s) => !s.radiusMeters || s.origin !== null, {
    path: ['origin'],
    message: 'ORIGIN_REQUIRED',
  });
export type Search = z.output<typeof searchSchema>;
export type Filters = Omit<Search, 'page' | 'pageSize'>;
export function readSearch(
  input: unknown,
  requestId = crypto.randomUUID() as string,
): { data: Search } | Failure {
  const result = searchSchema.safeParse(input);
  if (result.success) return { data: result.data };
  return {
    error: {
      code: 'VALIDATION',
      requestId,
      fields: result.error.issues.map((i) => ({
        path: i.path.join('.') || 'body',
        code:
          i.message === 'ORIGIN_REQUIRED'
            ? 'ORIGIN_REQUIRED'
            : i.code === 'unrecognized_keys'
              ? 'UNKNOWN_FIELD'
              : i.path[0] === 'category'
                ? 'UNKNOWN_CATEGORY'
                : i.code === 'not_multiple_of'
                  ? 'STEP'
                  : i.code === 'too_small' || i.code === 'too_big'
                    ? 'RANGE'
                    : 'FORMAT',
      })),
    },
  };
}
export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}
export function searchPublished(
  places: (PlaceDetail & { menuItems?: PublicItem[] })[],
  s: Search,
  mode: 'demo' | 'live',
  catalogVersion: string,
  measure = distance,
  now = Date.now(),
) {
  const dish = searchesMenu(s);
  const criteria = dish ? venueSelection(s) : s;
  const zone = s.cityId ? cities[s.cityId].zone : undefined;
  const date =
    s.lateOpen || s.openAt ? kyivMinute(now, zone)?.slice(0, 10) : undefined;
  const tonight = date
    ? kyivInstant(date + 'T' + (s.openAt ?? '22:00'), zone)
    : null;
  const matches = places
    .filter(
      (p) =>
        (!s.cityId || p.cityId === s.cityId) &&
        (!s.stationFood || p.counter?.kind === 'station-food') &&
        (!(s.lateOpen || s.openAt) ||
          (tonight !== null && opening(p, tonight) === 'opened')) &&
        matchesAmenities(p.amenities, s.amenities, now) &&
        matchesFeatures(p.features, criteria, p.dishFeatures) &&
        (!s.category || p.categoryKeys.includes(s.category)) &&
        (s.averageBillMaxMinor === null ||
          (p.averageBillMinor !== null &&
            p.averageBillMinor <= s.averageBillMaxMinor)) &&
        (!s.q ||
          (p.counter &&
            [
              'азс',
              'заправка',
              'їжа на азс',
              'кафе на азс',
              'petrol station',
              'gas station',
              'station food',
            ].includes(s.q)) ||
          [
            p.name,
            p.address,
            ...(p.counter?.host ? [p.counter.host.name] : []),
          ].some((t) =>
            [t.original, t.translation].some(
              (v) => v && normalize(v).includes(s.q),
            ),
          )),
    )
    .map((p) => ({
      p,
      matchedDishes: dish
        ? matchingItems(
            p.menuKind === 'structured' ? (p.menuItems ?? []) : [],
            p.revisionId,
            s,
            now,
          )
        : undefined,
      d: s.origin ? measure(s.origin, p.point) : null,
    }))
    .filter(({ matchedDishes }) => !matchedDishes || matchedDishes.length > 0)
    .filter(
      ({ d }) => s.radiusMeters === null || (d !== null && d <= s.radiusMeters),
    )
    .sort(
      (a, b) =>
        (a.d ?? 0) - (b.d ?? 0) ||
        (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0),
    );
  const offset = (s.page - 1) * s.pageSize;
  const data = matches
    .slice(offset, offset + s.pageSize)
    .map(({ p, d, matchedDishes }) =>
      summary.parse({
        ...(p.cover ? { cover: p.cover } : {}),
        ...(matchedDishes ? { matchedDishes } : {}),
        id: p.id,
        ...(p.cityId ? { cityId: p.cityId } : {}),
        ...(p.counter ? { counter: p.counter } : {}),
        name: p.name,
        address: p.address,
        categoryKeys: p.categoryKeys,
        ...(p.menuChoices ? { menuChoices: p.menuChoices } : {}),
        ...(p.dishFeatures?.length ? { dishFeatures: p.dishFeatures } : {}),
        ...(p.features?.length ? { features: p.features } : {}),
        point: p.point,
        averageBillMinor: p.averageBillMinor,
        currency: p.currency,
        distanceMeters: d === null ? null : Math.round(d),
        temporaryClosed: p.temporaryClosed,
        menuKind: p.menuKind,
        checks: p.checks,
      }),
    );
  return results.parse({
    data,
    meta: {
      mode,
      catalogVersion: date ? catalogVersion + '-' + date : catalogVersion,
      page: s.page,
      pageSize: s.pageSize,
      total: matches.length,
      hasMore: offset + data.length < matches.length,
    },
  });
}
export type Navigation = {
  view: 'map' | 'list';
  selected: string | null;
  filters: Filters;
};
export function serializeRoute({ view, selected, filters }: Navigation) {
  const params = new URLSearchParams({ view });
  for (const key of [
    'category',
    'averageBillMaxMinor',
    'radiusMeters',
  ] as const) {
    if (filters[key] !== null) params.set(key, String(filters[key]));
  }
  if (selected) params.set('selected', uuid.parse(selected));
  return '/explore?' + params;
}
export function parseRoute(query: string) {
  const p = new URLSearchParams(query);
  const invalid: string[] = [];
  function value<T extends z.ZodType>(
    key: string,
    schema: T,
    number = false,
  ): z.output<T> | null {
    if (!p.has(key)) return null;
    const raw = p.get(key)!;
    const parsed = schema.safeParse(
      number && /^\d+$/.test(raw) ? Number(raw) : raw,
    );
    if (parsed.success && p.getAll(key).length === 1) return parsed.data;
    invalid.push(key);
    return null;
  }
  const { category, averageBillMaxMinor, radiusMeters } = searchSchema.shape;
  const filters: Filters = {
    q: '',
    origin: null,
    category: value('category', category),
    averageBillMaxMinor: value(
      'averageBillMaxMinor',
      averageBillMaxMinor,
      true,
    ),
    radiusMeters: value('radiusMeters', radiusMeters, true),
  };
  const view = value('view', z.enum(['map', 'list'])) ?? 'map';
  return {
    filters,
    view,
    selected: value('selected', uuid),
    invalid,
    pending: filters.radiusMeters !== null,
  };
}
