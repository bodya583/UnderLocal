import { Router, type Request } from 'express';
import { randomUUID } from 'node:crypto';
import { parseCookie } from 'cookie';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import {
  activityEvent,
  activityConsent,
  activityReport,
  activityVenue,
  activityWindow,
  visibleCounts,
  type ActivityKind,
} from '@underlocal/contracts/activity';
import { kyivMinute, nextKyivDay } from '@underlocal/contracts/fynway';
import { atomic, Fault, mode } from './db.ts';
import { sprintHost } from './sprint.ts';

const origin = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173');
const demo = mode === 'demo' && !sprintHost;
export const activityEnabled = demo && process.env.FYNWAY_ACTIVITY === '1';
export const collecting =
  activityEnabled &&
  process.env.FYNWAY_ACTIVITY_COLLECT === '1' &&
  process.env.NODE_ENV !== 'test' &&
  ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname);

function check(req: Request) {
  if (
    !collecting ||
    req.get('Origin') !== origin.origin ||
    req.get('DNT') === '1' ||
    req.get('Sec-GPC') === '1' ||
    req.get('Purpose') ||
    req.get('Sec-Purpose') ||
    req.get('Referer') ||
    Object.keys(req.query).length
  )
    throw new Fault(403, 'FORBIDDEN');
  if (!req.is('application/json')) throw new Fault(415, 'UNSUPPORTED_MEDIA');
}

// An eligibility check receives session cookies but no place or action.
// The single-use permission has no associated identity or event data.
const permits = new Map<string, number>();
export const activity = Router();
if (collecting) {
  activity.use(
    rateLimit({
      windowMs: 60_000,
      limit: 36,
      legacyHeaders: false,
      standardHeaders: 'draft-8',
      handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
    }),
  );
  activity.post('/permit', (req, res) => {
    check(req);
    const cookies = parseCookie(req.get('cookie') ?? '');
    if (
      !activityConsent.safeParse(req.body).success ||
      ['fynway', '__Host-fynway', 'fynway-owner', '__Host-fynway-owner'].some(
        (name) => cookies[name],
      )
    )
      throw new Fault(403, 'FORBIDDEN');
    if (permits.size >= 1024) throw new Fault(429, 'RATE_LIMITED');
    const permit = randomUUID();
    permits.set(permit, Date.now() + 10_000);
    setTimeout(() => permits.delete(permit), 10_000).unref();
    res.json({ data: { permit } });
  });
  activity.post('/count', async (req, res) => {
    check(req);
    const permit = req.get('X-Activity-Permit') ?? '';
    const until = permits.get(permit);
    permits.delete(permit);
    if (!until || until <= Date.now() || req.get('Cookie'))
      throw new Fault(403, 'FORBIDDEN');
    const input = activityEvent.safeParse(req.body);
    if (!input.success) throw new Fault(422, 'VALIDATION');
    const { placeId, kind } = input.data;
    await atomic(async (db) => {
      const day = kyivMinute(Date.now())?.slice(0, 10);
      if (!day) throw new Fault(503, 'UNAVAILABLE');
      await db.query(
        `INSERT INTO profile_activity(place_id,day,profile,menu,directions)
    SELECT id,$2::date,($3::text='profile')::int,($3='menu')::int,($3='directions')::int
    FROM public_place WHERE id=$1 AND ($3<>'menu' OR kind<>'none')
      AND ($3<>'directions' OR (lat IS NOT NULL AND lng IS NOT NULL))
    ON CONFLICT(place_id,day) DO UPDATE SET
     profile=profile_activity.profile+excluded.profile,
     menu=profile_activity.menu+excluded.menu,
     directions=profile_activity.directions+excluded.directions`,
        [placeId, day, kind],
      );
    });
    res.status(204).end();
  });
}

export async function ownerActivity(
  db: PoolClient,
  actor: string,
  req: Request,
) {
  const place = activityVenue.safeParse(req.params.id);
  if (!place.success || Object.keys(req.query).length)
    throw new Fault(404, 'NOT_FOUND');
  const access = await db.query(
    `SELECT m.id FROM membership m JOIN owner_user u ON u.id=m.applicant AND u.active
  JOIN place p ON p.id=m.place_id AND p.published IS NOT NULL
  WHERE m.applicant=$1 AND m.place_id=$2 AND m.revoked IS NULL FOR SHARE OF m,p`,
    [actor, place.data],
  );
  if (!access.rowCount) throw new Fault(403, 'FORBIDDEN');
  const { days, oldest, today } = activityWindow(Date.now());
  const result = await db.query<{ day: string } & Record<ActivityKind, number>>(
    `
  SELECT to_char(day,'YYYY-MM-DD') AS day,profile,menu,directions
  FROM profile_activity WHERE place_id=$1 AND day >= $2 AND day < $3`,
    [place.data, oldest, today],
  );
  const visible = new Map(
    result.rows.map((row) => [row.day, visibleCounts(row)]),
  );
  return activityReport.parse({
    collecting,
    days: days.map((day) => ({ day, counts: visible.get(day) ?? null })),
  });
}

// Existing aggregates must age out even after the collection flag is turned off.
export function startActivityCleanup() {
  if (!demo) return;
  async function sweep() {
    try {
      const available = await atomic(async (db) => {
        const {
          rows: [table],
        } = await db.query("SELECT to_regclass('profile_activity') AS name");
        if (!table.name) return false;
        const { oldest } = activityWindow(Date.now());
        await db.query('DELETE FROM profile_activity WHERE day<$1', [oldest]);
        return true;
      });
      if (!available) return;
      const now = Date.now();
      setTimeout(
        sweep,
        Math.max(1000, (nextKyivDay(now) ?? now + 3600000) - now + 200),
      ).unref();
    } catch {
      if (activityEnabled) console.error('Activity cleanup unavailable');
      setTimeout(sweep, 3600000).unref();
    }
  }
  void sweep();
}
