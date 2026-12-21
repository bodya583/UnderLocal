import { z } from 'zod';
import { searchSchema } from './search.js';
const {
  category,
  q,
  amenities,
  include,
  exclude,
  dishQuery,
  dishRequirements,
  itemPriceMaxMinor,
  lateOpen,
  openAt,
  stationFood,
} = searchSchema.shape;
const budget = z.int().min(0).max(1000000).nullable().optional();
export const savedFilters = z
  .strictObject({
    category,
    q,
    amenities,
    include,
    exclude,
    dishQuery,
    dishRequirements,
    itemPriceMaxMinor,
    lateOpen,
    openAt,
    stationFood,
    picks: z
      .array(z.enum(['coffee', 'lunch', 'dessert', 'fastfood', 'breakfast']))
      .max(5)
      .optional(),
    averageBillMinMinor: budget,
    averageBillMaxMinor: budget,
    radiusMeters: z.int().positive().multipleOf(10).nullable().optional(),
    cityListings: z.literal(true).optional(),
    minRating: z
      .union([z.literal(3.5), z.literal(4), z.literal(4.5)])
      .optional(),
  })
  .refine(
    (f) =>
      !(f.lateOpen && f.openAt) &&
      !f.include?.some((k) => f.exclude?.includes(k)) &&
      (f.averageBillMinMinor ?? 0) <= (f.averageBillMaxMinor ?? 1000000),
  );
const ids = z.array(z.uuid()).max(100);
const name = z.string().trim().min(1).max(42);
export const preferences = z.strictObject({
  avatar: z
    .enum(['coffee', 'dessert', 'fastfood', 'lunch', 'breakfast'])
    .optional(),
  preferred: name.optional(),
  searches: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
  reports: z
    .array(z.strictObject({ id: z.uuid().nullable(), at: z.iso.datetime() }))
    .max(20)
    .optional(),
  displayName: z.string().trim().max(50),
  history: z.boolean(),
  presets: z.array(z.strictObject({ name, filters: savedFilters })).max(15),
  collections: z.array(z.strictObject({ name, ids })).max(15),
  recent: ids,
  visited: ids,
  wanted: ids,
});
export const preferencesUpdate = z.strictObject({
  version: z.int().nonnegative(),
  settings: preferences,
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  displayName: '',
  history: false,
  presets: [],
  collections: [],
  recent: [],
  visited: [],
  wanted: [],
};

export const sharedAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), name, ids }),
  z.strictObject({
    action: z.literal('join'),
    token: z.string().regex(/^[a-f0-9]{48}$/),
  }),
  z.strictObject({ action: z.literal('rename'), id: z.uuid(), name }),
  z.strictObject({
    action: z.enum(['remove', 'add']),
    id: z.uuid(),
    place: z.uuid(),
  }),
  z.strictObject({
    action: z.enum(['invite', 'private', 'delete', 'leave']),
    id: z.uuid(),
  }),
]);
export type SharedAction = z.infer<typeof sharedAction>;
export type SharedGroup = {
  id: string;
  name: string;
  owner: boolean;
  members: number;
  venues: { id: string; name: string }[];
};
