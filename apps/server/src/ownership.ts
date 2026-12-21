import type { PoolClient } from 'pg';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { uuid } from '@underlocal/contracts/fynway';
import {
  applyClaim,
  claimReview,
  proposalReview,
  proposal,
  revoke,
  draft,
  type Draft,
} from '@underlocal/contracts/editor';
import { Fault } from './db.ts';
import { load, validate } from './edit.ts';
import { citiesEnabled, checkCity } from './cities.ts';
import { complete, saveRevision } from './revision.ts';

const ok = (data: unknown = { saved: true }) => ({
  status: 200,
  body: { data },
});
function parse<T>(
  schema: {
    safeParse: (
      x: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: { path: PropertyKey[] }[] } };
  },
  body: unknown,
) {
  const value = schema.safeParse(body);
  if (!value.success)
    throw new Fault(422, 'VALIDATION', [
      { path: value.error.issues[0].path.join('.') || 'body', code: 'FORMAT' },
    ]);
  return value.data;
}
const conflict = (): never => {
  throw new Fault(409, 'VERSION_CONFLICT');
};
const denied = (): never => {
  throw new Fault(403, 'FORBIDDEN');
};
const missing = (): never => {
  throw new Fault(404, 'NOT_FOUND');
};
const labels = `r.profile->'name' AS name,r.profile->'address' AS address`;

async function home(db: PoolClient, actor: string) {
  const claims = await db.query(
    `SELECT c.id,c.place_id AS "placeId",c.state,c.channel,c.created,c.reason,m.revoked,m.reason AS "revocation",${labels}
 FROM owner_claim c JOIN place p ON p.id=c.place_id JOIN revision r ON r.id=c.publication LEFT JOIN membership m ON m.claim_id=c.id
 WHERE c.applicant=$1 ORDER BY c.created DESC LIMIT 60`,
    [actor],
  );
  const places = await db.query(
    `SELECT p.id,${labels},q.state,q.reason
 FROM membership m JOIN place p ON p.id=m.place_id JOIN revision r ON r.id=p.published
 LEFT JOIN LATERAL (SELECT state,reason FROM proposal WHERE grant_id=m.id ORDER BY created DESC LIMIT 1) q ON true
 WHERE m.applicant=$1 AND m.revoked IS NULL ORDER BY m.created DESC`,
    [actor],
  );
  return ok({ claims: claims.rows, places: places.rows });
}
async function queue(db: PoolClient) {
  const claims =
    await db.query(`SELECT c.id,c.place_id AS "placeId",c.created,c.channel,u.login,${labels},p.published IS DISTINCT FROM c.publication AS stale
 FROM owner_claim c JOIN revision r ON r.id=c.publication JOIN place p ON p.id=c.place_id JOIN owner_user u ON u.id=c.applicant AND u.active WHERE c.state='pending' ORDER BY c.created LIMIT 50`);
  const grants =
    await db.query(`SELECT m.id,m.place_id AS "placeId",m.created,u.login,${labels}
 FROM membership m JOIN place p ON p.id=m.place_id JOIN owner_claim c ON c.id=m.claim_id JOIN revision r ON r.id=c.publication JOIN owner_user u ON u.id=m.applicant
 WHERE m.revoked IS NULL ORDER BY m.created DESC`);
  const proposals =
    await db.query(`SELECT q.id,m.place_id AS "placeId",u.login,q.created,q.draft,q.publication,q.version,${labels},
 (p.version<>q.version OR p.working IS DISTINCT FROM q.publication OR p.published IS DISTINCT FROM q.publication) AS stale
 FROM proposal q JOIN membership m ON m.id=q.grant_id JOIN owner_user u ON u.id=m.applicant AND u.active
 JOIN place p ON p.id=m.place_id JOIN revision r ON r.id=q.publication
 WHERE m.revoked IS NULL AND q.state='pending' ORDER BY q.created LIMIT 20`);
  for (const q of proposals.rows) {
    if (!q.stale) q.original = (await load(db, q.placeId, true)).working;
  }
  return ok({
    claims: claims.rows,
    grants: grants.rows,
    proposals: proposals.rows,
  });
}
async function apply(db: PoolClient, actor: string, body: unknown) {
  const { placeId, channel } = parse(applyClaim, body);
  const place = (
    await db.query('SELECT published FROM place WHERE id=$1 FOR UPDATE', [
      placeId,
    ])
  ).rows[0];
  if (!place?.published) missing();
  const {
    rows: [{ active, recent }],
  } = await db.query(
    `SELECT EXISTS(SELECT 1 FROM membership WHERE applicant=$1 AND place_id=$2 AND revoked IS NULL) AS active,
 (SELECT count(*) FROM owner_claim WHERE applicant=$1 AND place_id=$2 AND created>now()-interval '24 hours')::int AS recent`,
    [actor, placeId],
  );
  if (active) throw new Fault(409, 'ALREADY_GRANTED');
  if (recent >= 3) throw new Fault(429, 'CLAIM_LIMIT');
  const c = await db.query(
    'INSERT INTO owner_claim(applicant,place_id,publication,channel) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',
    [actor, placeId, place.published, channel],
  );
  if (!c.rowCount) throw new Fault(409, 'PENDING');
  return ok(c.rows[0]);
}

async function decide(
  db: PoolClient,
  actor: string,
  id: string,
  body: unknown,
) {
  const decision = parse(claimReview, body);
  const c = (
    await db.query(
      `SELECT c.*,p.published FROM owner_claim c JOIN place p ON c.place_id=p.id JOIN owner_user u ON u.id=c.applicant AND u.active
 WHERE c.id=$1 AND c.state='pending' FOR UPDATE OF c,p`,
      [id],
    )
  ).rows[0];
  if (!c || (decision.approve && c.published !== c.publication)) conflict();
  if (decision.approve)
    await db.query(
      'INSERT INTO membership(claim_id,applicant,place_id) VALUES ($1,$2,$3)',
      [id, c.applicant, c.place_id],
    );
  await db.query(
    'UPDATE owner_claim SET state=$2,reviewer=$3,closed=now(),reason=$4,note=$5 WHERE id=$1',
    [
      id,
      decision.approve ? 'approved' : 'rejected',
      actor,
      decision.approve ? null : decision.reason,
      decision.approve ? decision.note : null,
    ],
  );
  return ok();
}

async function place(db: PoolClient, actor: string, id: string, req: Request) {
  const grant = (
    await db.query(
      'SELECT id FROM membership WHERE applicant=$1 AND place_id=$2 AND revoked IS NULL FOR UPDATE',
      [actor, id],
    )
  ).rows[0];
  if (!grant) denied();
  const current = await load(db, id, true);
  if (req.method === 'GET') {
    const latest = (
      await db.query(
        'SELECT id,state,reason,draft,version FROM proposal WHERE grant_id=$1 ORDER BY created DESC LIMIT 1',
        [grant.id],
      )
    ).rows[0];
    return ok({ draft: current.working, version: current.version, latest });
  }
  const input = parse(proposal, req.body);
  if (input.expectedVersion !== current.version || current.hasPendingChanges)
    conflict();
  // Only IDs in this published version are available to the applicant.
  const prior = complete(current.working);
  for (const section of input.draft.menu?.sections ?? []) {
    const parent = prior.menu.sections.find((s) => s.id === section.id);
    if (section.id && !parent) denied();
    for (const item of section.items)
      if (item.id && !parent?.items.some((i) => i.id === item.id)) denied();
  }
  await validate(db, id, input.draft, prior, true);
  if (isDeepStrictEqual(complete(input.draft), prior))
    throw new Fault(422, 'UNCHANGED');
  const q = await db.query(
    'INSERT INTO proposal(grant_id,version,publication,draft) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',
    [grant.id, current.version, current.publishedRevisionId, input.draft],
  );
  if (!q.rowCount) throw new Fault(409, 'PENDING');
  return ok(q.rows[0]);
}

// Approval only creates a new working revision. Publication still goes through team review.
async function stage(
  db: PoolClient,
  actor: string,
  q: { place_id: string; version: number; publication: string; draft: Draft },
) {
  const id = q.place_id;
  const prev = await load(db, id);
  if (
    prev.hasPendingChanges ||
    prev.version !== q.version ||
    prev.publishedRevisionId !== q.publication
  )
    conflict();
  const old = complete(prev.working);
  const proposed = draft.parse(q.draft);
  const sources = structuredClone(old.sources);
  // A reviewer confirmed only the media actually present in this submission.
  const assets = complete(proposed);
  const menuMedia =
    assets.menu.photo ||
    assets.menu.sections.some((s) => s.items.some((i) => i.photo));
  for (const s of sources) {
    if (
      (s.scope === 'menu' && menuMedia) ||
      (s.scope === 'profile' && assets.photos.length)
    )
      s.mediaPermission = true;
  }
  const d = await validate(db, id, { ...proposed, sources }, old);
  if (citiesEnabled) await checkCity(db, id, prev.cityId, d);
  const revision = randomUUID();
  await saveRevision(db, id, revision, d);
  await db.query(
    'UPDATE place SET version=version+1,working=$2,updated_at=now() WHERE id=$1',
    [id, revision],
  );
  await db.query(
    "INSERT INTO change_log(actor,place_id,action,version) VALUES($1,$2,'save',$3)",
    [actor, id, q.version + 1],
  );
}
async function review(
  db: PoolClient,
  actor: string,
  id: string,
  body: unknown,
) {
  const decision = parse(proposalReview, body);
  const q = (
    await db.query(
      `SELECT q.*,m.place_id FROM proposal q JOIN membership m ON m.id=q.grant_id
 JOIN owner_user u ON u.id=m.applicant AND u.active WHERE q.id=$1 AND m.revoked IS NULL AND q.state='pending' FOR UPDATE OF m,q`,
      [id],
    )
  ).rows[0];
  if (!q) conflict();
  if (decision.approve) await stage(db, actor, q);
  await db.query(
    'UPDATE proposal SET state=$2,reviewer=$3,closed=now(),reason=$4 WHERE id=$1',
    [
      id,
      decision.approve ? 'approved' : 'rejected',
      actor,
      decision.approve ? null : decision.reason,
    ],
  );
  return ok();
}
export async function ownership(
  db: PoolClient,
  req: Request,
  actor: string,
  role: 'owner' | 'team',
) {
  const { method, params, body } = req;
  const resource = req.path.split('/')[1];
  const id = params.id ? parse(uuid, params.id) : '',
    action = params.action;
  if (method === 'GET' && !action) {
    if (!id && resource === 'claims')
      return role === 'team' ? queue(db) : home(db, actor);
    if (role === 'owner' && resource === 'places')
      return id ? place(db, actor, id, req) : home(db, actor);
  }
  if (method !== 'POST') return missing();
  if (role === 'owner') {
    if (!id && resource === 'claims') return apply(db, actor, body);
    if (
      action === 'withdraw' &&
      (resource === 'claims' || resource === 'proposals')
    ) {
      const sql =
        resource === 'claims'
          ? "UPDATE owner_claim SET state='withdrawn',closed=now() WHERE id=$1 AND applicant=$2 AND state='pending'"
          : "UPDATE proposal SET state='withdrawn',closed=now() WHERE id=$1 AND grant_id IN (SELECT id FROM membership WHERE applicant=$2 AND revoked IS NULL) AND state='pending'";
      if (!(await db.query(sql, [id, actor])).rowCount) denied();
      return ok();
    }
    if (resource === 'places' && action === 'proposals')
      return place(db, actor, id, req);
  } else {
    if (resource === 'claims' && action === 'decision')
      return decide(db, actor, id, body);
    if (resource === 'proposals' && action === 'decision')
      return review(db, actor, id, body);
    if (resource === 'memberships' && action === 'revoke') {
      const { reason } = parse(revoke, body);
      const m = await db.query(
        'UPDATE membership SET revoked=now(),reviewer=$2,reason=$3 WHERE id=$1 AND revoked IS NULL',
        [id, actor, reason],
      );
      if (!m.rowCount) conflict();
      await db.query(
        "UPDATE proposal SET state='withdrawn',closed=now() WHERE grant_id=$1 AND state='pending'",
        [id],
      );
      return ok();
    }
  }
  return missing();
}
