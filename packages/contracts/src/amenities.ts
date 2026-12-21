import { z } from 'zod';

export const amenityKeys = [
  'card',
  'cash',
  'stepFree',
  'ramp',
  'pets',
  'wifi',
  'generator',
] as const;
export const amenityId = z.enum(amenityKeys);
export type Amenity = (typeof amenityKeys)[number];
export const amenityState = z.enum(['yes', 'no', 'unknown']);
export type AmenityState = z.infer<typeof amenityState>;
export const amenitySelection = z.partialRecord(amenityId, amenityState);
export type AmenitySelection = z.infer<typeof amenitySelection>;
const scope = z.enum(['counter', 'entrance', 'hall', 'premises']);
export const amenityScope = {
  card: 'counter',
  cash: 'counter',
  stepFree: 'entrance',
  ramp: 'entrance',
  pets: 'hall',
  wifi: 'hall',
  generator: 'premises',
} as const satisfies Record<Amenity, z.infer<typeof scope>>;
export const amenityFact = z.strictObject({
  state: amenityState,
  scope,
  checkedAt: z.iso.datetime(),
  validUntil: z.iso.datetime().optional(),
});
export type AmenityFact = z.infer<typeof amenityFact>;
export const amenityFacts = z.partialRecord(amenityId, amenityFact);
export type AmenityFacts = z.infer<typeof amenityFacts>;
export const amenityCoverage = z.strictObject({
  total: z.int().nonnegative(),
  known: z.record(amenityId, z.int().nonnegative()),
});
export type AmenityCoverage = z.infer<typeof amenityCoverage>;
export function canFilterAmenity(stats: AmenityCoverage, k: Amenity) {
  return stats.known[k] >= 5 && stats.known[k] * 2 >= stats.total;
}
export function amenityValue(
  fact: AmenityFact | undefined,
  now = Date.now(),
): AmenityState {
  if (
    !fact ||
    Date.parse(fact.checkedAt) > now ||
    (fact.validUntil && Date.parse(fact.validUntil) <= now)
  )
    return 'unknown';
  return fact.state;
}
export function matchesAmenities(
  facts: AmenityFacts | undefined,
  selection: AmenitySelection | undefined,
  now: number,
) {
  return (
    !selection ||
    amenityKeys.every(
      (k) => !selection[k] || amenityValue(facts?.[k], now) === selection[k],
    )
  );
}
export function parseAmenities(params: URLSearchParams, enabled: boolean) {
  const result: AmenitySelection = {};
  let invalid = false;
  for (const pair of params.getAll('amenities').flatMap((v) => v.split(','))) {
    const [key, state, ...tail] = pair.split(':');
    const id = amenityId.safeParse(key),
      v = amenityState.safeParse(state);
    if (
      !enabled ||
      !id.success ||
      !v.success ||
      tail.length ||
      result[id.data]
    ) {
      invalid = true;
      continue;
    }
    result[id.data] = v.data;
  }
  return { value: Object.keys(result).length ? result : undefined, invalid };
}
export function amenityQuery(selection?: AmenitySelection) {
  const keys = amenityKeys.filter((k) => selection?.[k]);
  return keys.length
    ? '&amenities=' + keys.map((k) => k + ':' + selection![k]).join(',')
    : '';
}
