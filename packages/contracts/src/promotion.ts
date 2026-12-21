import { z } from 'zod';
import { kyivInstant } from './calendar.js';

// Only the bundled showcase and its immutable, reviewed sample revisions.
export const samplePlace = /^10000000-0000-4000-8000-0000000000[0-9]{2}$/;
export const sampleRevision = /^30000000-0000-4000-8000-0000000000[0-9]{2}$/;
export const disclosure = 'paid-sample-v1' as const;
export const creatives = ['profile-v1', 'menu-v1'] as const;
const creative = z.enum(creatives);
const instant = z.iso.datetime({ precision: 3 });
const version = {
  expectedVersion: z.int().nonnegative(),
  placeVersion: z.int().positive(),
};
const material = { creative, disclosure: z.literal(disclosure) };
export const campaignCommand = z.discriminatedUnion('action', [
  z.strictObject({
    ...version,
    ...material,
    action: z.literal('submit'),
    start: z.string().length(16),
    end: z.string().length(16),
  }),
  z.strictObject({
    ...version,
    action: z.literal('approve'),
    reviewed: z.literal(true),
  }),
  z.strictObject({ ...version, action: z.enum(['pause', 'resume', 'cancel']) }),
]);
export type CampaignCommand = z.infer<typeof campaignCommand>;
export const campaignDesk = z.strictObject({
  ...version,
  serverNow: instant,
  name: z.string().min(1),
  canReview: z.boolean(),
  campaign: z
    .strictObject({
      ...material,
      start: instant,
      end: instant,
      state: z.enum([
        'pending',
        'scheduled',
        'active',
        'suspended',
        'cancelled',
        'expired',
        'stale',
      ]),
    })
    .nullable(),
});
export type CampaignDesk = z.infer<typeof campaignDesk>;

const day = 86400000;
export function campaignPeriod(start: string, end: string, now: number) {
  const from = kyivInstant(start),
    until = kyivInstant(end);
  if (
    from === null ||
    until === null ||
    from < now - 15 * 60000 ||
    from > now + 30 * day ||
    until <= now ||
    until <= from ||
    until - from > 7 * day
  )
    return null;
  return { from: new Date(from), until: new Date(until) };
}
export const promotionScope = z.strictObject({
  placeIds: z.array(z.string().regex(samplePlace)).min(1).max(100),
  catalogVersion: z.string().regex(/^\d{1,20}(?:-\d{4}-\d{2}-\d{2})?$/),
});
export const promotionReading = z
  .strictObject({
    serverNow: instant,
    slot: z
      .strictObject({
        ...material,
        placeId: z.string().regex(samplePlace),
        start: instant,
        end: instant,
      })
      .nullable(),
  })
  .refine(
    ({ slot, serverNow }) =>
      !slot || (slot.start <= serverNow && serverNow < slot.end),
  );
export type Slot = NonNullable<z.infer<typeof promotionReading>['slot']>;
