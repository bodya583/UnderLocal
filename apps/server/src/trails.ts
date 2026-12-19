import type { PoolClient } from 'pg';
import type { Request } from 'express';
import { isDeepStrictEqual } from 'node:util';
import {
  candidate,
  itinerary,
  pilot,
  release,
  trailDraft,
  trailChange,
  trailDesk,
  withinCity,
  type Candidate,
  type Release,
  type TrailDraft,
} from '@underlocal/contracts/fynway';
import { searchArea, citiesEnabled } from './cities.ts';
import { mode, Fault } from './db.ts';

export const trailsEnabled =
  mode === 'demo' &&
  process.env.FYNWAY_TRAILS === '1' &&
  process.env.PGHOST === '127.0.0.1' &&
  !!process.env.PGDATABASE?.startsWith('fynway_demo') &&
  !process.env.FYNWAY_SPRINT_HOST;

type Row = {
  id: string;
  version: number;
  draft: TrailDraft;
  published: Release | null;
};
const invalid = (code = 'FORMAT') =>
  new Fault(422, 'VALIDATION', [{ path: 'trail', code }]);
const conflict = () => new Fault(409, 'VERSION_CONFLICT');

// Never look up a missing stop in a private revision or a stored snapshot.
// published_at also changes when the same revision is republished.
async function available(db: PoolClient, only?: string[]) {
  const area = await searchArea(db, '$1');
  const values: unknown[] = citiesEnabled ? [pilot] : [];
  if (only) values.push(only);
  const { rows } = await db.query(
    `
 SELECT p.id, p.revision_id::text || '/' || extract(epoch from p.published_at)::text AS stamp,
 p.profile->'name' AS name,p.profile->'address' AS address,
 jsonb_build_object('lat',p.lat,'lng',p.lng) AS point,
 p.kind AS "menuKind",p.checks->>'menu' AS "menuAt"
 FROM public_place p WHERE (p.checks->>'profile')::timestamptz BETWEEN now()-interval '720 hours' AND now()
 AND NOT COALESCE((p.profile->>'temporaryClosed')::boolean,false) ${area}
 ${only ? ' AND p.id=ANY($' + values.length + '::uuid[])' : ''}
 ORDER BY p.profile->'name'->>'original',p.id`,
    values,
  );
  const pool = new Map<string, Candidate>();
  for (const row of rows) {
    const at = Date.parse(row.menuAt);
    const result = candidate.safeParse({
      ...row,
      menuAt: Number.isFinite(at) ? new Date(at).toISOString() : null,
    });
    if (result.success && withinCity(pilot, result.data.point))
      pool.set(row.id, result.data);
  }
  return pool;
}

export async function guestTrails(db: PoolClient) {
  const { rows } = await db.query(
    'SELECT published FROM food_trail WHERE published IS NOT NULL ORDER BY id',
  );
  const records = rows.map((r) => release.parse(r.published));
  if (!records.length) return [];
  const pool = await available(
    db,
    records.flatMap((r) => r.orderedPlaceIds),
  );
  const now = Date.now();
  return records.flatMap((r) => itinerary(r, pool, now) ?? []);
}

async function desk(db: PoolClient, savedId?: string) {
  const { rows } = await db.query<Row>(
    'SELECT id,version,draft,published FROM food_trail ORDER BY updated_at DESC,id',
  );
  const pool = await available(db);
  const now = Date.now();
  const records = rows.map((r) => {
    const draft = trailDraft.parse(r.draft);
    const live =
      r.published && itinerary(release.parse(r.published), pool, now);
    return {
      id: r.id,
      version: r.version,
      draft,
      live: !r.published
        ? 'draft'
        : !live
          ? 'withdrawn'
          : live.stops.includes(null)
            ? 'partial'
            : 'published',
      pending:
        !!r.published &&
        (draft.theme !== r.published.theme ||
          !isDeepStrictEqual(
            draft.orderedPlaceIds,
            r.published.orderedPlaceIds,
          )),
    };
  });
  return trailDesk.parse({ options: [...pool.values()], records, savedId });
}

export async function manageTrails(
  db: PoolClient,
  req: Request,
  actor: string,
) {
  if (Object.keys(req.query).length) throw invalid();
  if (req.method === 'GET') return desk(db);
  const parsed = trailChange.safeParse(req.body);
  if (!parsed.success) throw invalid();
  const input = parsed.data;
  const creating = input.action === 'create';
  const old = creating
    ? undefined
    : (
        await db.query<Row>(
          'SELECT id,version,draft,published FROM food_trail WHERE id=$1 FOR UPDATE',
          [input.id],
        )
      ).rows[0];
  if (!creating) {
    if (!old) throw new Fault(404, 'NOT_FOUND');
    if (old.version !== input.expectedVersion) throw conflict();
  }
  let id = old?.id;
  if (input.action === 'create' || input.action === 'save') {
    const draft = input.draft;
    const pool = await available(db, draft.orderedPlaceIds);
    if (
      draft.orderedPlaceIds.some(
        (key) => !pool.has(key) && !old?.draft.orderedPlaceIds.includes(key),
      )
    )
      throw invalid('UNVERIFIED');
    if (!old) {
      const { rows } = await db.query(
        'INSERT INTO food_trail(draft,edited_by) VALUES($1,$2) RETURNING id',
        [draft, actor],
      );
      id = rows[0].id;
    } else
      await db.query(
        'UPDATE food_trail SET version=version+1,draft=$2,edited_by=$3,updated_at=now() WHERE id=$1',
        [id, draft, actor],
      );
  } else if (old) {
    let published: Release | null = null;
    if (input.action === 'publish') {
      const draft = trailDraft.parse(old.draft);
      const ids = draft.orderedPlaceIds;
      if (ids.length < 2) throw invalid('REQUIRED');
      // Keep place publication stable between the final review and commit.
      await db.query(
        'SELECT id FROM place WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE',
        [ids],
      );
      const pool = await available(db, ids);
      if (ids.some((key) => !pool.has(key))) throw invalid('UNVERIFIED');
      if (
        !isDeepStrictEqual(
          input.stamps,
          ids.map((key) => pool.get(key)!.stamp),
        )
      )
        throw conflict();
      published = release.parse({
        ...draft,
        id,
        revision: old.version + 1,
        checkedAt: new Date().toISOString(),
        stamps: input.stamps,
      });
    } else if (!old.published) throw new Fault(409, 'INVALID_TRANSITION');
    await db.query(
      'UPDATE food_trail SET version=version+1,published=$2,reviewer=$3,edited_by=$4,updated_at=now() WHERE id=$1',
      [id, published, published ? actor : null, actor],
    );
  }
  return desk(db, id);
}
