import type {
  SimulationCommand,
  SimulationReading,
  SimulationState,
} from '@underlocal/contracts/subscription';
import { disclosure } from '@underlocal/contracts/promotion';

export type Period = {
  cycle: number;
  status: SimulationState;
  startedAt: Date;
  endsAt: Date;
};
const open = (status: SimulationState) =>
  status === 'pending' || status === 'active';
const duration = 5 * 60000;

type Transition =
  | { result: 'applied' | 'ignored' | 'read'; period: Period | null }
  | { error: 'INVALID_CYCLE' | 'SIMULATED_OUTAGE' };

// Each action can happen at most once per tester and cycle. No renewals.
// Derive expiry before considering input, even if delivery was interrupted.
export function reconcile(
  previous: Period | null,
  now: Date,
  cmd?: SimulationCommand,
): Transition {
  const period =
    previous && open(previous.status) && previous.endsAt <= now
      ? { ...previous, status: 'expired' as const }
      : previous;
  if (!cmd) return { period, result: 'read' };
  const { cycle, action } = cmd;
  const current = period?.cycle ?? 0;
  const ignored = { period, result: 'ignored' as const };
  if (cycle < current) return ignored;
  if (action === 'begin') {
    if (cycle === current) return ignored;
    if (cycle !== current + 1 || (period && open(period.status)))
      return { error: 'INVALID_CYCLE' };
    return {
      result: 'applied',
      period: {
        cycle,
        status: 'pending',
        startedAt: now,
        endsAt: new Date(now.getTime() + duration),
      },
    };
  }
  if (!period || cycle !== current) return { error: 'INVALID_CYCLE' };
  if (!open(period.status)) return ignored;
  if (action === 'outage') return { error: 'SIMULATED_OUTAGE' };
  if (action === 'confirm' && period.status === 'active') return ignored;
  // A withdrawal may arrive before confirmation. It still closes this cycle.
  const status = {
    confirm: 'active',
    cancel: 'cancelled',
    revoke: 'revoked',
    expire: 'expired',
  } as const;
  return { period: { ...period, status: status[action] }, result: 'applied' };
}

export function reading(
  change: Extract<Transition, { period: unknown }>,
  now: Date,
): SimulationReading {
  const { period, result } = change;
  return {
    simulation: true,
    serverNow: now.toISOString(),
    result,
    period: period
      ? {
          ...period,
          startedAt: period.startedAt.toISOString(),
          endsAt: period.endsAt.toISOString(),
        }
      : null,
    preview:
      period?.status === 'active'
        ? {
            disclosure,
            creative: 'menu-v1',
            name: { uk: 'Тестова кав’ярня', en: 'Sample coffee shop' },
          }
        : null,
  };
}
