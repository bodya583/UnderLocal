import { profileFeatures } from './features.ts';
import type { PoolClient } from 'pg';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { categories, uuid } from '@underlocal/contracts/fynway';
import {
  create,
  replace,
  transition,
  editor,
  type Draft,
} from '@underlocal/contracts/editor';
import { complete, saveRevision, sections } from './revision.ts';
import { mode, Fault } from './db.ts';

type State = ReturnType<typeof complete>;
const bad = (path: string, code = 'FORMAT'): never => {
  throw new Fault(422, 'VALIDATION', [{ path, code }]);
};
const visible = `p.id,p.version,r.profile->'name' AS name, CASE WHEN p.published IS NOT NULL THEN 'published' WHEN p.ever THEN 'unpublished' ELSE 'draft' END AS visibility,
 p.working IS DISTINCT FROM p.published AS "hasPendingChanges",p.updated_at AS "updatedAt"`;
export async function load(db: PoolClient, id: string, published = false) {
  const {
    rows: [row],
  } = await db.query(
    `SELECT ${visible},p.published AS "publishedRevisionId",r.id AS revision,r.profile,r.lat,r.lng,r.bill,r.kind,r.photo,
 ARRAY(SELECT category_key FROM place_category WHERE revision_id=r.id ORDER BY position) AS keys
 FROM place p JOIN revision r ON r.id=${published ? 'p.published' : 'p.working'} WHERE p.id=$1 FOR UPDATE OF p`,
    [id],
  );
  if (!row) throw new Fault(404, 'NOT_FOUND');
  const sources = published
    ? { rows: [] }
    : await db.query(
        'SELECT scope,kind,reference,checked_at AS "checkedAt",media_permission AS "mediaPermission" FROM evidence WHERE revision_id=$1 ORDER BY scope',
        [row.revision],
      );
  const working = {
    ...row.profile,
    features: profileFeatures(id, row.profile.features) ?? [],
    point: row.lat === null ? null : { lat: row.lat, lng: row.lng },
    averageBillMinor: row.bill,
    categoryKeys: row.keys,
    menu: {
      kind: row.kind,
      photo: row.photo,
      sections: await sections(db, row.revision),
    },
    sources: sources.rows.map((s) => ({
      ...s,
      checkedAt: s.checkedAt?.toISOString() ?? null,
    })),
  };
  const {
    version,
    visibility,
    hasPendingChanges,
    updatedAt,
    publishedRevisionId,
  } = row;
  return editor.parse({
    id,
    version,
    visibility,
    hasPendingChanges,
    updatedAt: updatedAt.toISOString(),
    working,
    publishedRevisionId,
  });
}
function scopeValues({
  menu,
  hours,
  averageBillMinor,
  sources: _,
  ...profile
}: State) {
  return { profile, bill: averageBillMinor, hours, menu };
}
export async function validate(
  db: PoolClient,
  id: string,
  input: Draft,
  old?: State,
  submitting = false,
) {
  if (input.categoryKeys?.some((k) => !categories.some((c) => c.key === k)))
    bad('categoryKeys', 'UNKNOWN_CATEGORY');
  const ids = new Set<string>();
  for (const s of input.menu?.sections ?? []) {
    for (const child of [s, ...s.items]) {
      if (!child.id) continue;
      if (ids.has(child.id)) bad('menu', 'DUPLICATE');
      ids.add(child.id);
      const sql =
        child === s
          ? 'SELECT 1 FROM menu_section c JOIN revision r ON c.revision_id=r.id WHERE r.place_id=$1 AND c.id=$2'
          : 'SELECT 1 FROM menu_item c JOIN revision r ON c.revision_id=r.id WHERE r.place_id=$1 AND c.id=$2';
      if (!old || !(await db.query(sql, [id, child.id])).rowCount) bad('menu');
    }
  }
  const d = complete(input);
  for (const s of d.sources) {
    const path = 'sources.' + s.scope;
    if ((s.kind === 'synthetic') !== (mode === 'demo')) bad(path);
    if (!s.checkedAt) continue;
    if (Date.parse(s.checkedAt) > Date.now()) bad(path, 'RANGE');
    const before = old?.sources.find((v) => v.scope === s.scope);
    const moved =
      old &&
      (!isDeepStrictEqual(old.address, d.address) ||
        !isDeepStrictEqual(old.point, d.point));
    const carried = before?.checkedAt === s.checkedAt;
    if (
      (s.scope === 'profile' && moved) ||
      (old &&
        carried &&
        (!isDeepStrictEqual(
          scopeValues(old)[s.scope],
          scopeValues(d)[s.scope],
        ) ||
          !isDeepStrictEqual(s, before)))
    )
      s.checkedAt = null;
    else if (!carried) s.checkedAt = new Date().toISOString();
  }
  for (const media of [
    ...d.photos,
    d.menu.photo,
    ...d.menu.sections.flatMap((s) => s.items.map((i) => i.photo)),
  ]) {
    if (!media) continue;
    if (
      mode !== 'demo' ||
      !['fixture-menu', 'fixture-food'].includes(media.assetKey)
    )
      bad('photos');
  }
  if (submitting) return d;
  const permit = (scope: string) =>
    d.sources.some((s) => s.scope === scope && s.mediaPermission);
  if (d.photos.length && !permit('profile')) bad('photos', 'UNVERIFIED');
  if (
    (d.menu.photo ||
      d.menu.sections.some((s) => s.items.some((i) => i.photo))) &&
    !permit('menu')
  )
    bad('menu.photo', 'UNVERIFIED');
  return d;
}
function review(d: State) {
  if (!d.point) bad('point', 'REQUIRED');
  if (!d.address) bad('address', 'REQUIRED');
  if (!d.categoryKeys.length) bad('categoryKeys', 'REQUIRED');
  function requireReview(scope: string) {
    if (
      !d.sources.some(
        (s) =>
          s.scope === scope &&
          s.checkedAt &&
          Date.parse(s.checkedAt) <= Date.now(),
      )
    )
      bad('sources.' + scope, 'UNVERIFIED');
  }
  requireReview('profile');
  if (d.averageBillMinor !== null) requireReview('bill');
  if (d.hours.some((day) => day.state !== 'unknown')) requireReview('hours');
  if (d.menu.kind !== 'none') requireReview('menu');
}
async function list(db: PoolClient, req: Request) {
  if (Object.keys(req.query).some((k) => !['page', 'pageSize'].includes(k)))
    throw new Fault(400, 'BAD_REQUEST');
  function positive(name: string, n: number, max: number) {
    const v = req.query[name];
    if (v === undefined) return n;
    if (
      typeof v !== 'string' ||
      !/^\d+$/.test(v) ||
      Number(v) < 1 ||
      Number(v) > max
    )
      throw new Fault(400, 'BAD_REQUEST');
    return Number(v);
  }
  const page = positive('page', 1, 2147483647),
    pageSize = positive('pageSize', 50, 100);
  const {
    rows: [{ total }],
  } = await db.query('SELECT count(*)::int AS total FROM place');
  const { rows: data } = await db.query(
    `SELECT ${visible} FROM place p JOIN revision r ON r.id=p.working ORDER BY p.updated_at DESC,p.id LIMIT $1 OFFSET $2`,
    [pageSize, (page - 1) * pageSize],
  );
  return {
    status: 200,
    body: {
      data,
      meta: { total, page, pageSize, hasMore: total > page * pageSize },
    },
  };
}
export async function edit(db: PoolClient, req: Request, actor: string) {
  const { method, params } = req;
  const key = params.id;
  if (key && !uuid.safeParse(key).success) throw new Fault(400, 'BAD_REQUEST');
  const id = key ? String(key) : randomUUID();
  if (method === 'GET' && !params.action)
    return key
      ? { status: 200, body: { data: await load(db, id) } }
      : list(db, req);
  const action =
    method === 'POST'
      ? !key
        ? 'create'
        : params.action
      : method === 'PUT' && key && !params.action
        ? 'save'
        : '';
  if (
    !['create', 'save', 'publish', 'unpublish'].includes(String(action)) ||
    (params.action && !['publish', 'unpublish'].includes(String(params.action)))
  )
    throw new Fault(404, 'NOT_FOUND');
  const parsed = (
    action === 'create' ? create : action === 'save' ? replace : transition
  ).safeParse(req.body);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new Fault(422, 'VALIDATION', [
      {
        path: i.path.join('.') || 'body',
        code:
          i.code === 'unrecognized_keys'
            ? 'UNKNOWN_FIELD'
            : i.message === 'OVERLAP'
              ? 'OVERLAP'
              : 'FORMAT',
      },
    ]);
  }
  const prev = key ? await load(db, id) : null;
  if (
    prev &&
    (!('expectedVersion' in parsed.data) ||
      prev.version !== parsed.data.expectedVersion)
  )
    throw new Fault(409, 'VERSION_CONFLICT');
  if ('draft' in parsed.data) {
    const d = await validate(
      db,
      id,
      parsed.data.draft,
      prev ? complete(prev.working) : undefined,
    );
    const revision = randomUUID();
    if (!prev)
      await db.query('INSERT INTO place(id,working) VALUES($1,$2)', [
        id,
        revision,
      ]);
    await saveRevision(db, id, revision, d);
    if (prev)
      await db.query(
        'UPDATE place SET version=version+1,working=$2,updated_at=now() WHERE id=$1',
        [id, revision],
      );
  } else if (prev) {
    const publishing = action === 'publish';
    if (publishing ? !prev.hasPendingChanges : !prev.publishedRevisionId)
      throw new Fault(409, 'INVALID_TRANSITION');
    if (publishing)
      review(await validate(db, id, prev.working, complete(prev.working)));
    await db.query(
      `UPDATE place SET version=version+1,updated_at=now(),ever=true,published=CASE WHEN $2 THEN working END,published_at=CASE WHEN $2 THEN now() END WHERE id=$1`,
      [id, publishing],
    );
    await db.query('UPDATE catalogue SET version=version+1');
  } else throw new Fault(400, 'BAD_REQUEST');
  const data = await load(db, id);
  await db.query(
    'INSERT INTO change_log(actor,place_id,action,version) VALUES($1,$2,$3,$4)',
    [actor, id, action, data.version],
  );
  return { status: prev ? 200 : 201, body: { data } };
}
