import { z } from 'zod';
import { freshness, menuKind, point, textOf, uuid } from './models.js';

// The pilot uses original, neutral editorial copy. A venue name cannot
// linger in a free-text introduction after the venue is withdrawn.
export const trailThemes = {
  pause: {
    title: { uk: 'Місто на смак', en: 'A taste of the city' },
    description: {
      uk: 'Команда обрала різні заклади Житомира для однієї прогулянки. Починайте з будь-якої зупинки.',
      en: 'Our team picked a mix of places in Zhytomyr for one outing. Start at any stop.',
    },
  },
  coffee: {
    title: { uk: 'Від кави до солодкого', en: 'Coffee and something sweet' },
    description: {
      uk: 'Ідея для перерви удвох. Спершу оберіть напій, а потім знайдіть улюблений десерт.',
      en: 'A break for two. Choose a drink first, then find a favourite dessert.',
    },
  },
  table: {
    title: { uk: 'Обід і ще трохи міста', en: 'Lunch and a little more' },
    description: {
      uk: 'Почніть із місця для обіду. Наступні зупинки залиште для неспішної розмови за напоєм.',
      en: 'Start with a lunch spot. Save the next stops for a long conversation over drinks.',
    },
  },
} as const;
export const maxStops = 8;
const theme = z.enum(['pause', 'coffee', 'table']);
export type TrailTheme = z.infer<typeof theme>;
export const trailDraft = z.strictObject({
  theme,
  orderedPlaceIds: z
    .array(uuid)
    .min(1)
    .max(maxStops)
    .refine((ids) => new Set(ids).size === ids.length),
});
export type TrailDraft = z.infer<typeof trailDraft>;
const revision = z.int().positive();
const stamp = z.string().min(1).max(100);
export const release = trailDraft
  .extend({
    id: uuid,
    revision,
    checkedAt: z.iso.datetime(),
    stamps: z.array(stamp).min(2).max(maxStops),
  })
  .refine((v) => v.stamps.length === v.orderedPlaceIds.length);
export type Release = z.infer<typeof release>;
export const candidate = z.strictObject({
  id: uuid,
  stamp,
  name: textOf(140),
  address: textOf(240),
  point,
  menuKind,
  menuAt: z.iso.datetime().nullable(),
});
export type Candidate = z.infer<typeof candidate>;
const stop = candidate
  .pick({ id: true, name: true, address: true, point: true })
  .extend({ menu: z.enum(['none', 'current', 'stale']) });
export type TrailStop = z.infer<typeof stop>;
const copy = z.strictObject({ uk: z.string().min(1), en: z.string().min(1) });
export const trail = z.strictObject({
  id: uuid,
  title: copy,
  description: copy,
  revision,
  checkedAt: z.iso.datetime(),
  stops: z
    .array(stop.nullable())
    .min(2)
    .max(maxStops)
    .refine((s) => s.filter(Boolean).length >= 2),
});
export type Trail = z.infer<typeof trail>;
export const trailList = z.array(trail);
export const menuState = (place: Candidate, now: number) =>
  place.menuKind === 'none'
    ? 'none'
    : place.menuAt &&
        Date.parse(place.menuAt) <= now &&
        freshness(place.menuAt, now) === 'checked'
      ? 'current'
      : 'stale';
export function itinerary(
  record: Release,
  candidates: ReadonlyMap<string, Candidate>,
  now: number,
): Trail | null {
  const { id, theme, revision, checkedAt } = record;
  if (Date.parse(checkedAt) > now || freshness(checkedAt, now) !== 'checked')
    return null;
  const stops = record.orderedPlaceIds.map((key, index) => {
    const p = candidates.get(key);
    if (!p || p.stamp !== record.stamps[index]) return null;
    return {
      id: p.id,
      name: p.name,
      address: p.address,
      point: p.point,
      menu: menuState(p, now),
    };
  });
  if (stops.filter(Boolean).length < 2) return null;
  return trail.parse({ id, ...trailThemes[theme], revision, checkedAt, stops });
}
const target = { id: uuid, expectedVersion: revision };
export const trailChange = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), draft: trailDraft }),
  z.strictObject({ action: z.literal('save'), ...target, draft: trailDraft }),
  z.strictObject({
    action: z.literal('publish'),
    ...target,
    reviewed: z.literal(true),
    stamps: z.array(stamp).min(2).max(maxStops),
  }),
  z.strictObject({ action: z.literal('unpublish'), ...target }),
]);
export type TrailChange = z.infer<typeof trailChange>;
export const trailDesk = z.strictObject({
  options: z.array(candidate),
  records: z.array(
    z.strictObject({
      id: uuid,
      version: revision,
      draft: trailDraft,
      live: z.enum(['draft', 'published', 'partial', 'withdrawn']),
      pending: z.boolean(),
    }),
  ),
  savedId: uuid.optional(),
});
export type TrailDesk = z.infer<typeof trailDesk>;
