import {
  amenityKeys,
  amenityScope,
  amenityValue,
  type Amenity,
  type AmenityFacts,
} from '@underlocal/contracts/fynway';
import { venueChecks, type VenueChecks } from '@underlocal/contracts/editor';
import { mode } from './db.ts';

export const amenitiesEnabled =
  mode === 'demo' && process.env.FYNWAY_AMENITIES === '1';
// These are explicit fictional observations on the 25 fixed showcase revisions.
// Neither a missing feature nor a different attribute supplies a negative answer.
const examples: Record<Amenity, { yes: number[]; no: number[] }> = {
  card: {
    yes: [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
      22, 23, 24, 25,
    ],
    no: [],
  },
  cash: {
    yes: [1, 2, 3, 5, 6, 7, 9, 10, 11, 12, 13, 15, 16, 18, 19, 20, 21, 22, 24],
    no: [4, 8, 17],
  },
  stepFree: {
    yes: [1, 7, 12, 17, 23],
    no: [2, 3, 4, 5, 6, 8, 9, 10, 13, 14, 16, 18, 20, 21, 25],
  },
  ramp: {
    yes: [1, 6, 12, 17, 19, 24],
    no: [2, 4, 5, 8, 9, 11, 13, 14, 15, 16, 18, 21, 23],
  },
  pets: {
    yes: [2, 6, 11, 14, 21, 23, 25],
    no: [1, 3, 4, 5, 7, 9, 10, 12, 13, 15, 16, 18, 22],
  },
  wifi: {
    yes: [5, 8, 10, 12, 13, 15, 16, 18, 22, 24, 25],
    no: [1, 2, 4, 6, 7, 9, 14, 17, 20, 23],
  },
  generator: {
    yes: [3, 5, 13, 18, 21, 24],
    no: [1, 4, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 20, 22, 25],
  },
};
export function readChecks(
  raw: unknown,
  revision: string,
  checkedAt?: string | null,
): VenueChecks {
  if (!amenitiesEnabled) return {};
  // Skip retired or malformed records individually, never promote them to "no".
  if (raw && typeof raw === 'object') {
    const result: VenueChecks = {};
    for (const key of amenityKeys)
      if (Object.hasOwn(raw, key)) {
        const parsed = venueChecks.safeParse({ [key]: Reflect.get(raw, key) });
        if (parsed.success) result[key] = parsed.data[key];
      }
    return result;
  }
  if (
    !checkedAt ||
    !/^30000000-0000-4000-8000-0000000000(0[1-9]|1[0-9]|2[0-5])$/.test(revision)
  )
    return {};
  const n = Number(revision.slice(-2));
  const values: VenueChecks = {};
  for (const k of amenityKeys) {
    const { yes, no } = examples[k];
    values[k] = {
      scope: amenityScope[k],
      state: yes.includes(n) ? 'yes' : no.includes(n) ? 'no' : 'unknown',
      reference: 'Showcase ' + n + ' / ' + k,
      checkedAt,
      validUntil: new Date(Date.parse(checkedAt) + 90 * 86400000).toISOString(),
    };
  }
  return values;
}
// Project each field explicitly. Internal references must never reach guests.
export function publicAmenities(
  raw: unknown,
  revision: string,
  checkedAt?: string | null,
  now = Date.now(),
) {
  const checks = readChecks(raw, revision, checkedAt);
  const result: AmenityFacts = {};
  for (const k of amenityKeys) {
    const fact = checks[k];
    if (!fact) continue;
    result[k] = {
      scope: fact.scope,
      state: amenityValue(fact, now),
      checkedAt: fact.checkedAt,
      ...(fact.validUntil ? { validUntil: fact.validUntil } : {}),
    };
  }
  return result;
}
