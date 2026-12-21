import { z } from 'zod';

// Only these two existing synthetic db:showcase venues participate.
export const pilotPlaces = [
  '10000000-0000-4000-8000-000000000013',
  '10000000-0000-4000-8000-000000000014',
] as const;
export const pilotPlace = z.enum(pilotPlaces);
export const loyaltyRules = 'pilot-1';
export const spendPoints = 5;
export const cardDays = 30;
export const cardCode = z.string().regex(/^[A-F0-9]{12}$/);
// PostgreSQL returns UUIDs in lower case, including idempotency keys.
const key = z.uuid().toLowerCase();
const ref = { code: cardCode, key };
export const participantAction = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('join'),
    key,
    consent: z.literal(true),
    rules: z.literal(loyaltyRules),
  }),
  z.strictObject({ action: z.literal('leave'), ...ref }),
  z.strictObject({ action: z.literal('dispute'), ...ref, target: key }),
]);
export const operatorAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('lookup'), code: cardCode }),
  z.strictObject({ action: z.literal('issue'), ...ref }),
  z.strictObject({ action: z.literal('redeem'), ...ref }),
  z.strictObject({ action: z.literal('reverse'), ...ref, target: key }),
  z.strictObject({ action: z.literal('decline'), ...ref, target: key }),
]);
export type PlayerAction = z.infer<typeof participantAction>;
export type OperatorAction = z.infer<typeof operatorAction>;
const reason = z.enum([
  'insufficient',
  'expired',
  'closed',
  'alreadyHandled',
  'unavailable',
]);
const event = z.strictObject({
  id: key,
  action: z.enum(['issue', 'redeem', 'reverse', 'dispute', 'decline', 'leave']),
  delta: z.int(),
  at: z.iso.datetime(),
  target: key.nullable(),
  rejection: reason.nullable(),
});
const card = z.strictObject({
  code: cardCode,
  rules: z.literal(loyaltyRules),
  joined: z.iso.datetime(),
  expires: z.iso.datetime(),
  state: z.enum(['active', 'expired', 'closed', 'paused']),
  balance: z.int().nonnegative(),
});
const snapshot = {
  place: pilotPlace,
  now: z.iso.datetime(),
  card: card.nullable(),
  result: z.enum(['read', 'completed', 'duplicate', 'rejected']),
  rejection: reason.nullable(),
};
export const loyaltyView = z.strictObject({
  ...snapshot,
  events: z.array(event),
});
export const operatorView = z.strictObject({
  ...snapshot,
  events: z.array(
    event.extend({
      mine: z.boolean().nullable(), // null marks a participant event
    }),
  ),
  pending: z.array(cardCode),
});
export type LoyaltyView = z.infer<typeof loyaltyView>;
export type OperatorView = z.infer<typeof operatorView>;
export type Entry = LoyaltyView['events'][number];
export type Rejection = z.infer<typeof reason>;
export function reviewState(events: Entry[], id: string) {
  let status: 'clear' | 'pending' | 'declined' | 'reversed' = 'clear';
  for (const e of events) {
    if (e.target !== id || e.rejection) continue;
    if (e.action === 'reverse') return 'reversed' as const;
    if (e.action === 'dispute') status = 'pending';
    if (e.action === 'decline') status = 'declined';
  }
  return status;
}
