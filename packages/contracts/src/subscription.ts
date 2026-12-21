import { z } from 'zod';
import { disclosure } from './promotion.js';

const cycle = z.int().min(1).max(2147483647);
const status = z.enum(['pending', 'active', 'expired', 'cancelled', 'revoked']);
const instant = z.iso.datetime({ precision: 3 });

export const simulationCommand = z.strictObject({
  cycle,
  action: z.enum(['begin', 'confirm', 'cancel', 'revoke', 'expire', 'outage']),
});
export type SimulationCommand = z.infer<typeof simulationCommand>;
export type SimulationState = z.infer<typeof status>;

const preview = z.strictObject({
  disclosure: z.literal(disclosure),
  creative: z.literal('menu-v1'),
  name: z.strictObject({ uk: z.string().min(1), en: z.string().min(1) }),
});
export const simulationReading = z
  .strictObject({
    simulation: z.literal(true),
    serverNow: instant,
    result: z.enum(['read', 'applied', 'ignored']),
    period: z
      .strictObject({
        cycle,
        status,
        startedAt: instant,
        endsAt: instant,
      })
      .nullable(),
    preview: preview.nullable(),
  })
  .refine(({ period, preview, serverNow }) => {
    if (!period) return preview === null;
    const open = period.status === 'active' || period.status === 'pending';
    return (
      period.startedAt < period.endsAt &&
      (!open || period.endsAt > serverNow) &&
      (period.status === 'active') === (preview !== null)
    );
  });
export type SimulationReading = z.infer<typeof simulationReading>;
