import { uuid } from '@underlocal/contracts/fynway';
import type { Request, Router } from 'express';
import type { PoolClient } from 'pg';
import {
  waitWindowMs,
  observationTime,
  waitCommand,
  waitDesk,
  waitReading,
} from '@underlocal/contracts/wait';
import { atomic, mode, Fault } from './db.ts';
import { sprintHost } from './sprint.ts';

export const waitEnabled =
  mode === 'demo' && !sprintHost && process.env.FYNWAY_WAIT === '1';

function placeId(req: Request) {
  const id = uuid.safeParse(req.params.id);
  if (!id.success) throw new Fault(400, 'BAD_REQUEST');
  return id.data;
}

type Current = {
  now: Date;
  placeVersion: number;
  version: number;
  grantId: string | null;
  minutes: number | null;
  observed: Date | null;
  expires: Date | null;
  eligible: boolean;
};
async function current(db: PoolClient, id: string) {
  // Determine the last action first, then test visibility. Filtering inside
  // the lateral query would resurrect older reports on expiry or revocation.
  const {
    rows: [row],
  } = await db.query<Current>(
    `
 SELECT clock_timestamp() AS now,p.version AS "placeVersion",coalesce(e.version,0) AS version,
 e.grant_id AS "grantId",e.minutes,e.observed_at AS observed,e.expires_at AS expires,
 (e.publication=p.published AND e.published_at=p.published_at AND
   (t.active IS TRUE OR (m.revoked IS NULL AND o.active IS TRUE))) AS eligible
 FROM place p LEFT JOIN LATERAL (
   SELECT * FROM wait_event WHERE place_id=p.id ORDER BY version DESC LIMIT 1
 ) e ON true
 LEFT JOIN team_user t ON t.id=e.team_id
 LEFT JOIN membership m ON m.id=e.grant_id AND m.place_id=p.id
 LEFT JOIN owner_user o ON o.id=m.applicant
 WHERE p.id=$1 AND p.published IS NOT NULL`,
    [id],
  );
  if (!row) throw new Fault(404, 'NOT_FOUND');
  const now = row.now.getTime();
  const estimate =
    row.eligible &&
    row.minutes !== null &&
    row.observed &&
    row.expires &&
    row.observed.getTime() <= now &&
    row.expires.getTime() > now
      ? {
          placeId: id,
          source: row.grantId ? 'venue' : 'team',
          minutes: row.minutes,
          observedAt: row.observed.toISOString(),
          expiresAt: row.expires.toISOString(),
        }
      : null;
  return {
    row,
    reading: waitReading.parse({ serverNow: row.now.toISOString(), estimate }),
  };
}

export function mountWait(router: Router) {
  router.get('/places/:id/wait', async (req, res) => {
    const id = placeId(req);
    const data = await atomic(
      async (db) => (await current(db, id)).reading,
      true,
    );
    res.json({ data });
  });
}

export async function manageWait(
  db: PoolClient,
  req: Request,
  role: 'team' | 'owner',
  actor: string,
) {
  const write = req.method === 'POST',
    id = placeId(req);
  let grantId: string | null = null;
  if (role === 'owner') {
    // Same lock order as a P12 proposal. Revoked grants cannot be reused.
    const {
      rows: [grant],
    } = await db.query(
      `SELECT m.id FROM membership m JOIN owner_user o ON o.id=m.applicant
    WHERE m.applicant=$1 AND m.place_id=$2 AND m.revoked IS NULL AND o.active
    ${write ? 'FOR SHARE OF m' : ''}`,
      [actor, id],
    );
    if (!grant) throw new Fault(403, 'FORBIDDEN');
    grantId = grant.id;
  }
  if (write) {
    // Lock the outlet even for its first observation. Read the clock and
    // latest version in a new statement after any concurrent writer commits.
    await db.query('SELECT id FROM place WHERE id=$1 FOR UPDATE', [id]);
  }
  const { row, reading } = await current(db, id);
  const canRevoke =
    !!reading.estimate && (role === 'team' || row.grantId === grantId);
  if (!write)
    return waitDesk.parse({
      ...reading,
      expectedVersion: row.version,
      placeVersion: row.placeVersion,
      canRevoke,
    });

  const parsed = waitCommand.safeParse(req.body);
  if (!parsed.success) throw new Fault(422, 'VALIDATION');
  const command = parsed.data;
  if (
    command.expectedVersion !== row.version ||
    command.placeVersion !== row.placeVersion
  )
    throw new Fault(409, 'VERSION_CONFLICT');
  if (command.action === 'revoke' && !canRevoke)
    throw new Fault(403, 'FORBIDDEN');
  const now = row.now.getTime();
  const at =
    command.action === 'report'
      ? observationTime(
          command.observedAt,
          now,
          row.observed?.getTime() ?? null,
        )
      : now;
  if (at === null) throw new Fault(422, 'INVALID_OBSERVATION');
  const minutes = command.action === 'report' ? command.minutes : null;
  await db.query(
    `INSERT INTO wait_event(place_id,version,publication,published_at,team_id,grant_id,minutes,observed_at,recorded_at,expires_at)
  SELECT id,$2,published,published_at,$3,$4,$5,$6,$7,$8 FROM place WHERE id=$1`,
    [
      id,
      row.version + 1,
      role === 'team' ? actor : null,
      grantId,
      minutes,
      new Date(at),
      row.now,
      new Date(minutes === null ? at : at + waitWindowMs),
    ],
  );
  return { ok: true };
}
