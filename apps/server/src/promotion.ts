import type { Request, Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import {
  campaignCommand,
  campaignDesk,
  campaignPeriod,
  disclosure,
  promotionReading,
  promotionScope,
  samplePlace,
  type CampaignDesk,
} from '@underlocal/contracts/promotion';
import { atomic, mode, Fault } from './db.ts';
import { sprintHost } from './sprint.ts';

export const promotionsEnabled =
  mode === 'demo' && !sprintHost && process.env.FYNWAY_PROMOTIONS === '1';

// Only unchanged showcase publications are eligible. Check the publication
// timestamp too, so unpublish + republish cannot revive an old approval.
const sample = `JOIN evidence e ON e.revision_id=p.revision_id AND e.scope='profile' AND e.kind='synthetic'
 WHERE p.revision_id::text='3'||substr(p.id::text,2)`;
const samePublication =
  'c.revision_id=p.revision_id AND c.published_at=p.published_at';

// Independent quota and query. This cannot consume the organic search budget.
export function mountPromotion(app: Express) {
  app.post(
    '/api/promotions/match',
    rateLimit({
      windowMs: 60000,
      limit: 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
    }),
    async (req, res) => {
      if (!req.is('application/json'))
        throw new Fault(415, 'UNSUPPORTED_MEDIA');
      const scope = promotionScope.safeParse(req.body);
      if (!scope.success) throw new Fault(422, 'VALIDATION');
      const data = await atomic(async (db, version) => {
        const { placeIds, catalogVersion } = scope.data;
        const serverNow = new Date().toISOString();
        if (catalogVersion.split('-')[0] !== version)
          return { serverNow, slot: null };
        const {
          rows: [row],
        } = await db.query(
          `SELECT c.place_id AS "placeId",c.creative,c.disclosure,c.starts_at AS start,c.ends_at AS "end"
        FROM public_place p JOIN promotion c ON c.place_id=p.id AND ${samePublication}
        JOIN team_user reviewer ON reviewer.id=c.reviewer AND reviewer.active
        JOIN team_user author ON author.id=c.author AND author.active
        ${sample} AND p.id=ANY($1::uuid[]) AND c.state='approved' AND c.disclosure=$2
        AND c.starts_at<=$3 AND c.ends_at>$3 AND c.ends_at>clock_timestamp()
        ORDER BY c.starts_at,c.place_id LIMIT 1`,
          [placeIds, disclosure, serverNow],
        );
        return promotionReading.parse({
          serverNow,
          slot: row
            ? {
                ...row,
                start: row.start.toISOString(),
                end: row.end.toISOString(),
              }
            : null,
        });
      }, true);
      res.json({ data });
    },
  );
}

async function desk(
  db: PoolClient,
  id: string,
  actor: string,
): Promise<CampaignDesk> {
  const {
    rows: [row],
  } = await db.query(
    `SELECT p.profile->'name'->>'original' AS name,v.version AS "placeVersion",c.version,c.creative,c.disclosure,
    c.starts_at AS start,c.ends_at AS "end",c.author<>$2 AS "canReview",
    CASE WHEN c.state='cancelled' THEN 'cancelled'
         WHEN NOT (${samePublication}) OR author.active IS NOT TRUE
           OR (c.reviewer IS NOT NULL AND reviewer.active IS NOT TRUE) THEN 'stale'
         WHEN c.ends_at<=statement_timestamp() THEN 'expired'
         WHEN c.state='approved' THEN CASE WHEN c.starts_at<=statement_timestamp() THEN 'active' ELSE 'scheduled' END
         ELSE c.state END AS state,statement_timestamp() AS now
    FROM public_place p JOIN place v ON v.id=p.id
    LEFT JOIN promotion c ON c.place_id=p.id
    LEFT JOIN team_user author ON author.id=c.author
    LEFT JOIN team_user reviewer ON reviewer.id=c.reviewer
    ${sample} AND p.id=$1`,
    [id, actor],
  );
  if (!row) throw new Fault(404, 'NOT_FOUND');
  return campaignDesk.parse({
    name: row.name,
    serverNow: row.now.toISOString(),
    expectedVersion: row.version ?? 0,
    placeVersion: row.placeVersion,
    canReview: row.state === 'pending' && row.canReview,
    campaign: row.version
      ? {
          state: row.state,
          creative: row.creative,
          disclosure: row.disclosure,
          start: row.start.toISOString(),
          end: row.end.toISOString(),
        }
      : null,
  });
}

export async function managePromotion(
  db: PoolClient,
  req: Request,
  actor: string,
) {
  const id = req.params.id;
  if (typeof id !== 'string' || !samplePlace.test(id))
    throw new Fault(404, 'NOT_FOUND');
  if (req.method === 'GET') return desk(db, id, actor);
  const parsed = campaignCommand.safeParse(req.body);
  if (!parsed.success) throw new Fault(422, 'VALIDATION');
  const cmd = parsed.data;
  // Serialise both the first submission and later edits with publication.
  await db.query('SELECT id FROM place WHERE id=$1 FOR UPDATE', [id]);
  const current = await desk(db, id, actor);
  if (
    current.expectedVersion !== cmd.expectedVersion ||
    current.placeVersion !== cmd.placeVersion
  )
    throw new Fault(409, 'VERSION_CONFLICT');
  const state = current.campaign?.state;
  const replaceable =
    !state || state === 'expired' || state === 'cancelled' || state === 'stale';
  if (cmd.action === 'submit') {
    if (!replaceable) throw new Fault(409, 'VERSION_CONFLICT');
    const period = campaignPeriod(
      cmd.start,
      cmd.end,
      Date.parse(current.serverNow),
    );
    if (!period) throw new Fault(422, 'INVALID_PERIOD');
    await db.query(
      `INSERT INTO promotion(place_id,revision_id,published_at,version,creative,disclosure,starts_at,ends_at,state,author)
      SELECT id,published,published_at,$2,$3,$4,$5,$6,'pending',$7 FROM place WHERE id=$1
      ON CONFLICT(place_id) DO UPDATE SET
        revision_id=excluded.revision_id,published_at=excluded.published_at,version=excluded.version,
        creative=excluded.creative,disclosure=excluded.disclosure,starts_at=excluded.starts_at,
        ends_at=excluded.ends_at,state='pending',author=excluded.author,reviewer=NULL`,
      [
        id,
        cmd.expectedVersion + 1,
        cmd.creative,
        cmd.disclosure,
        period.from,
        period.until,
        actor,
      ],
    );
  } else {
    if (
      replaceable ||
      (cmd.action === 'approve' && state !== 'pending') ||
      (cmd.action === 'pause' && state !== 'scheduled' && state !== 'active') ||
      (cmd.action === 'resume' && state !== 'suspended')
    )
      throw new Fault(409, 'VERSION_CONFLICT');
    if (cmd.action === 'approve' && !current.canReview)
      throw new Fault(403, 'FORBIDDEN');
    const next = {
      approve: 'approved',
      pause: 'suspended',
      resume: 'approved',
      cancel: 'cancelled',
    }[cmd.action];
    await db.query(
      `UPDATE promotion SET version=version+1,state=$2,
       reviewer=CASE WHEN state='pending' AND $2='approved' THEN $3 ELSE reviewer END
       WHERE place_id=$1`,
      [id, next, actor],
    );
  }
  return desk(db, id, actor);
}
