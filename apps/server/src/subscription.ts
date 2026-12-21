import type { Request } from 'express';
import type { PoolClient } from 'pg';
import {
  simulationReading,
  simulationCommand,
} from '@underlocal/contracts/subscription';
import { Fault, mode } from './db.ts';
import { sprintHost } from './sprint.ts';
import { reconcile, reading, type Period } from './entitlement.ts';

export const simulationEnabled =
  mode === 'demo' &&
  !sprintHost &&
  process.env.FYNWAY_SUBSCRIPTION_SIMULATOR === '1' &&
  new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173').hostname ===
    '127.0.0.1';

export async function simulate(db: PoolClient, req: Request, tester: string) {
  if (Object.keys(req.query).length) throw new Fault(400, 'BAD_REQUEST');
  const input =
    req.method === 'POST' ? simulationCommand.safeParse(req.body) : null;
  if (input && !input.success) throw new Fault(422, 'VALIDATION');

  // Separate sessions of the same tester can race even on the first begin.
  // Sample the clock *after* acquiring the lock, never from a client payload.
  await db.query(
    "SELECT pg_advisory_xact_lock(hashtext('subscription_simulation'),hashtext($1))",
    [tester],
  );
  const {
    rows: [row],
  } = await db.query<{ now: Date } & Partial<Period>>(
    `SELECT statement_timestamp() AS now,s.cycle,s.status,
     s.started_at AS "startedAt",s.ends_at AS "endsAt"
     FROM (SELECT $1::uuid AS tester) a LEFT JOIN subscription_simulation s USING(tester)`,
    [tester],
  );
  const period = row.cycle
    ? {
        cycle: row.cycle,
        status: row.status!,
        startedAt: row.startedAt!,
        endsAt: row.endsAt!,
      }
    : null;
  const change = reconcile(period, row.now, input?.data);
  if ('error' in change)
    throw new Fault(change.error === 'INVALID_CYCLE' ? 409 : 503, change.error);
  if (change.result === 'applied' && change.period) {
    const { cycle, status, startedAt, endsAt } = change.period;
    await db.query(
      `INSERT INTO subscription_simulation(tester,cycle,status,started_at,ends_at)
        VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(tester) DO UPDATE SET cycle=excluded.cycle,status=excluded.status,
          started_at=excluded.started_at,ends_at=excluded.ends_at`,
      [tester, cycle, status, startedAt, endsAt],
    );
  }
  return simulationReading.parse(reading(change, row.now));
}
