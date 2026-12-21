import { cityId } from './cities.js';
import { calendar, interval } from './calendar.js';
import { amenityFacts } from './amenities.js';
import { declaration } from './dishes.js';
import { features, itemFeatures } from './features.js';
import { z } from 'zod';

export const uuid = z.uuid().lowercase();
const instant = z.iso.datetime();
export const mode = z.enum(['demo', 'live']);
export const nonempty = z.string().trim().min(1);
export const categoryKey = z.string().regex(/^[a-z][a-z0-9-]*$/);
export const category = z.strictObject({
  key: categoryKey,
  label: z.strictObject({ uk: nonempty, en: nonempty }),
  illustrationKey: categoryKey,
  order: z.int().nonnegative(),
});
export const point = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Point = z.infer<typeof point>;
export const toMap = ({ lat, lng }: Point): [number, number] => [lng, lat];
export const fromMap = ([lng, lat]: [number, number]) =>
  point.parse({ lat, lng });
export const textOf = (limit: number) =>
  z.strictObject({
    original: nonempty.max(limit),
    lang: z.enum(['uk', 'en']),
    translation: nonempty.max(limit).nullable(),
  });
const title = textOf(140);
export type Text = z.infer<typeof title>;
export const legacyMedia = z.strictObject({
  assetKey: categoryKey,
  alt: title,
});
export const reviewedPhoto = legacyMedia.extend({
  assetId: uuid,
  width: z.int().positive().max(1440),
  height: z.int().positive().max(1440),
});
export type ReviewedPhoto = z.infer<typeof reviewedPhoto>;
export const media = z.union([legacyMedia, reviewedPhoto]);
export const minor = z.int().nonnegative().max(2147483647);
export function parsePrice(value: string) {
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!m) return null;
  const result = minor.safeParse(
    Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')),
  );
  return result.success ? result.data : null;
}
const day = z
  .strictObject({
    weekday: z.int().min(1).max(7),
    state: z.enum(['unknown', 'closed', 'intervals']),
    intervals: z.array(interval).max(8),
  })
  .refine((d) => (d.state === 'intervals') === d.intervals.length > 0);
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export const hours = z
  .array(day)
  .length(7)
  .refine((days) => {
    if (new Set(days.map((d) => d.weekday)).size !== 7) return false;
    const spans = days.flatMap((d) =>
      d.intervals.map((i) => [
        (d.weekday - 1) * 1440 + minutes(i.start),
        (d.weekday - 1 + i.endDayOffset) * 1440 + minutes(i.end),
      ]),
    );
    spans.sort((a, b) => a[0] - b[0]);
    return spans.every(
      (s, i) => s[1] <= (spans[i + 1]?.[0] ?? spans[0][0] + 7 * 1440),
    );
  }, 'OVERLAP');
export const menuKind = z.enum(['none', 'photo', 'structured']);
export const item = z.strictObject({
  declaration: declaration.optional(),
  features: itemFeatures.optional(),
  id: uuid,
  name: title,
  description: textOf(2000).nullable(),
  portion: title.nullable(),
  priceMinor: minor.nullable(),
  photo: media.nullable(),
});
export const section = z.strictObject({
  id: uuid,
  title,
  items: z.array(item).min(1).max(300),
});
const currency = z.literal('UAH');
export const menu = z
  .strictObject({
    placeId: uuid,
    revisionId: uuid,
    currency,
    kind: menuKind,
    sections: z.array(section).max(30),
    photo: media.nullable(),
    verifiedAt: instant.nullable(),
  })
  .refine(
    (m) =>
      (m.kind === 'photo') === (m.photo !== null) &&
      (m.kind === 'structured') === m.sections.length > 0 &&
      m.sections.reduce((n, s) => n + s.items.length, 0) <= 300,
  );
export type Menu = z.infer<typeof menu>;
export const checks = z.strictObject({
  profileAt: instant.nullable(),
  billAt: instant.nullable(),
  hoursAt: instant.nullable(),
  menuAt: instant.nullable(),
});
export const dishMatch = item
  .pick({
    id: true,
    name: true,
    priceMinor: true,
    declaration: true,
    features: true,
  })
  .extend({ revisionId: uuid });
export type DishMatch = z.infer<typeof dishMatch>;
// A station is only an optional location hint. A counter is a full place.
export const foodCounter = z.strictObject({
  kind: z.literal('station-food'),
  host: z
    .strictObject({ name: title, nonstop: z.boolean(), checkedAt: instant })
    .optional(),
});
export type FoodCounter = z.infer<typeof foodCounter>;
export const summary = z.strictObject({
  rating: z
    .strictObject({
      count: z.int().nonnegative(),
      average: z.number().min(1).max(5).nullable(),
    })
    .optional(),
  counter: foodCounter.optional(),
  cityId: cityId.optional(),
  cover: reviewedPhoto.optional(),
  matchedDishes: z.array(dishMatch).min(1).max(300).optional(),
  menuChoices: z
    .array(z.enum(['breakfast', 'fastfood']))
    .max(2)
    .optional(),
  dishFeatures: z.array(itemFeatures).max(300).optional(),
  features: features.optional(),
  id: uuid,
  name: title,
  address: textOf(240),
  categoryKeys: z
    .array(categoryKey)
    .nonempty()
    .refine((a) => new Set(a).size === a.length),
  point,
  averageBillMinor: minor.positive().nullable(),
  currency,
  distanceMeters: z.int().nonnegative().nullable(),
  temporaryClosed: z.boolean(),
  menuKind,
  checks,
});
export const website = z
  .url({ protocol: /^https$/ })
  .max(2048)
  .refine((s) => {
    try {
      const u = new URL(s);
      return !u.username && !u.password;
    } catch {
      return false;
    }
  });
// Only canonical HTTPS destinations without user data, parameters or fragments.
// The server also requires an exact, place-specific match in the reviewed list.
export const destinationUrl = z
  .string()
  .max(512)
  .refine((value) => {
    try {
      const u = new URL(value);
      return (
        u.protocol === 'https:' &&
        u.origin + u.pathname === value &&
        /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$/.test(
          u.hostname,
        ) &&
        !u.port &&
        !u.hostname.split('.').some((part) => part.startsWith('xn--')) &&
        /^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)?$/.test(u.pathname)
      );
    } catch {
      return false;
    }
  });
export const orderDestination = z.strictObject({
  action: z.enum(['pickup', 'delivery']),
  provider: nonempty.max(60).regex(/^[\p{L}\p{M}\p{N} .&'’_-]+$/u),
  url: destinationUrl,
});
export type OrderDestination = z.infer<typeof orderDestination>;
export const menuAccess = z.strictObject({
  url: destinationUrl,
  orders: z.array(orderDestination).max(2),
});
export type MenuAccess = z.infer<typeof menuAccess>;
export const detail = summary.extend({
  calendar: calendar.optional(),
  menuAccess: menuAccess.optional(),
  amenities: amenityFacts.optional(),
  distanceMeters: z.null(),
  description: textOf(2000).nullable(),
  kind: title.nullable(),
  photos: z.array(media).max(8),
  publicPhone: z
    .string()
    .regex(/^\+?[0-9]{7,15}$/)
    .nullable(),
  website: website.nullable(),
  hours,
  zone: z.literal('Europe/Kyiv'),
  publishedAt: instant,
  revisionId: uuid,
});
export type PlaceDetail = z.infer<typeof detail>;

export const offlineLifetime = 24 * 60 * 60 * 1000;
export const offlineCard = detail
  .pick({ id: true, name: true, address: true, averageBillMinor: true })
  .extend({ fetchedAt: instant, expiresAt: instant })
  .refine((card) => {
    const ttl = Date.parse(card.expiresAt) - Date.parse(card.fetchedAt);
    return ttl > 0 && ttl <= offlineLifetime;
  });
export type OfflineCard = z.infer<typeof offlineCard>;
export type PlaceSummary = z.infer<typeof summary>;
export const pagination = {
  page: z.int().positive(),
  pageSize: z.int().min(1).max(100),
};
export const results = z.strictObject({
  data: z.array(summary).max(100),
  meta: z.strictObject({
    ...pagination,
    mode,
    total: z.int().nonnegative(),
    hasMore: z.boolean(),
    catalogVersion: nonempty,
  }),
});
export type Results = z.infer<typeof results>;
const content = <T extends z.ZodType>(data: T) =>
  z.strictObject({ data, meta: z.strictObject({ mode }) });
export const placeResponse = content(detail);
export const menuResponse = content(menu);
export const categoriesResponse = content(z.array(category));
export const fieldCode = z.enum([
  'REQUIRED',
  'RANGE',
  'STEP',
  'FORMAT',
  'UNKNOWN_CATEGORY',
  'ORIGIN_REQUIRED',
  'OVERLAP',
  'UNVERIFIED',
  'UNSAFE_LINK',
  'DUPLICATE',
  'UNKNOWN_FIELD',
]);
export const failure = z.strictObject({
  error: z.strictObject({
    code: z.enum([
      'VALIDATION',
      'BAD_REQUEST',
      'UNSUPPORTED_MEDIA',
      'TOO_LARGE',
      'AUTH_REQUIRED',
      'SESSION_EXPIRED',
      'INVALID_CREDENTIALS',
      'FORBIDDEN',
      'CSRF_REJECTED',
      'NOT_FOUND',
      'VERSION_CONFLICT',
      'INVALID_TRANSITION',
      'RATE_LIMITED',
      'INTERNAL',
      'UNAVAILABLE',
    ]),
    fields: z
      .array(z.strictObject({ path: nonempty, code: fieldCode }))
      .optional(),
    requestId: nonempty,
  }),
});
export type Failure = z.infer<typeof failure>;
export const freshness = (date: string | null, now: number) =>
  !date
    ? 'unknown'
    : now - Date.parse(date) > 30 * 86400000
      ? 'stale'
      : 'checked';
