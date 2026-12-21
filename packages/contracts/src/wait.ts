import { z } from 'zod';

// Proposed demo limits. A queue duration and its freshness are independent.
export const waitWindowMs = 10 * 60_000;
export const maxWaitMinutes = 120;
const minutes = z.int().min(0).max(maxWaitMinutes);
const instant = z.iso.datetime({ precision: 3 });
const version = {
  expectedVersion: z.int().nonnegative(),
  placeVersion: z.int().positive(),
};
export const waitCommand = z.discriminatedUnion('action', [
  z.strictObject({
    ...version,
    action: z.literal('report'),
    minutes,
    observedAt: z.union([z.literal('now'), instant]),
  }),
  z.strictObject({ ...version, action: z.literal('revoke') }),
]);
export type WaitCommand = z.infer<typeof waitCommand>;

const estimate = z
  .strictObject({
    placeId: z.uuid(),
    minutes,
    observedAt: instant,
    expiresAt: instant,
    source: z.enum(['venue', 'team']),
  })
  .refine(
    (e) => Date.parse(e.expiresAt) - Date.parse(e.observedAt) === waitWindowMs,
  );
export type Estimate = z.infer<typeof estimate>;
export const waitReading = z.strictObject({
  serverNow: instant,
  estimate: estimate.nullable(),
});
export const waitDesk = waitReading.extend({
  ...version,
  canRevoke: z.boolean(),
});
export type WaitDesk = z.infer<typeof waitDesk>;

export function observationTime(
  value: string,
  now: number,
  last: number | null,
) {
  const at = value === 'now' ? now : Date.parse(value);
  if (
    !Number.isFinite(at) ||
    at > now ||
    now - at >= waitWindowMs ||
    (last !== null && at <= last)
  )
    return null;
  return at;
}
export function remainingWaitMs(
  expiresAt: string,
  serverNow: string,
  elapsed: number,
) {
  return Math.max(
    0,
    Date.parse(expiresAt) - Date.parse(serverNow) - Math.max(0, elapsed),
  );
}
