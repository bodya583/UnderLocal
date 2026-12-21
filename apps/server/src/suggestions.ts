import { createHash, randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PoolClient } from 'pg';
import { citiesEnabled, assignCity, checkCity } from './cities.ts';
import { pilot, normalize, uuid } from '@underlocal/contracts/fynway';
import {
  decision,
  suggestion,
  type Suggestion,
  type Ticket,
} from '@underlocal/contracts/suggestions';
import { Fault, atomic, mode } from './db.ts';
import { load, validate } from './edit.ts';
import { complete, saveRevision } from './revision.ts';

export const suggestionsEnabled =
  mode === 'demo' && process.env.FYNWAY_SUGGESTIONS === '1';
const origin = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173')
  .origin;
const conflict = () => new Fault(409, 'VERSION_CONFLICT');
const missing = () => new Fault(404, 'NOT_FOUND');

function fingerprint(s: Suggestion) {
  // Ignore notes, case and spacing when deduplicating a proposed outlet.
  const parts =
    s.kind === 'new'
      ? [s.name, s.address]
      : [
          s.placeId,
          s.revisionId,
          s.field,
          ...(s.field === 'price' ? [s.itemId, s.priceMinor] : []),
          s.note ?? '',
        ];
  return createHash('sha256')
    .update(JSON.stringify(parts.map((x) => normalize(String(x)))))
    .digest('hex');
}
export const suggestions = Router();
suggestions.get('/status', (_req, res) => {
  res.json({ data: { enabled: suggestionsEnabled } });
});
if (suggestionsEnabled)
  suggestions.post(
    '/',
    rateLimit({
      windowMs: 60000,
      limit: 12,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
    }),
    async (req, res) => {
      if (req.get('Origin') !== origin) throw new Fault(403, 'FORBIDDEN');
      if (!req.is('application/json'))
        throw new Fault(415, 'UNSUPPORTED_MEDIA');
      const parsed = suggestion.safeParse(req.body);
      if (!parsed.success) throw new Fault(422, 'VALIDATION');
      const body = parsed.data;
      await atomic(async (db) => {
        const target = body.kind === 'correction' ? body : null;
        const item = target?.field === 'price' ? target.itemId : null;
        if (target) {
          const {
            rows: [place],
          } = await db.query(
            'SELECT published FROM place WHERE id=$1 AND published IS NOT NULL FOR SHARE',
            [target.placeId],
          );
          if (!place) throw missing();
          if (place.published !== target.revisionId) throw conflict();
          if (
            item &&
            !(
              await db.query(
                'SELECT 1 FROM menu_item WHERE revision_id=$1 AND id=$2',
                [target.revisionId, item],
              )
            ).rowCount
          )
            throw missing();
        }
        await db.query(
          `INSERT INTO suggestion(fingerprint,body,place_id,revision_id,item_id) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT(fingerprint) DO NOTHING`,
          [fingerprint(body), body, target?.placeId, target?.revisionId, item],
        );
      });
      // Same acknowledgment for a duplicate. No lookup of private candidates for guests.
      res.status(202).json({ data: { received: true } });
    },
  );

// Return the original published facts alongside the current revision for comparison.
const projection = `SELECT s.id,s.version,s.body,s.status,s.created_at AS "createdAt",s.result_id AS "resultId",s.reason,
 r.profile->'name'->>'original' AS "placeName", r.profile->'address'->>'original' AS address,
 i.item->'name'->>'original' AS "itemName",i.price,
 p.version AS "placeVersion",p.published AS "currentRevision",p.working IS DISTINCT FROM p.published AS "hasDraft",
 current_item.item->'name'->>'original' AS "currentItem",current_item.price AS "currentPrice"
 FROM suggestion s
 LEFT JOIN place p ON p.id=s.place_id
 LEFT JOIN revision r ON r.id=s.revision_id
 LEFT JOIN menu_item i ON i.revision_id=s.revision_id AND i.id=s.item_id
 LEFT JOIN menu_item current_item ON current_item.revision_id=p.published AND current_item.id=s.item_id
 WHERE s.created_at>now()-interval '30 days'`;
const candidates = `SELECT p.id,p.version,p.published IS NOT NULL AS published,
 r.profile->'name'->>'original' AS name, r.profile->'address'->>'original' AS address
 FROM place p JOIN revision r ON p.working=r.id`;
async function createDraft(
  db: PoolClient,
  ticket: Ticket,
  targetVersion: number | undefined,
  actor: string,
) {
  const s = ticket.body;
  const rev = randomUUID();
  let id: string;
  let version: number;
  if (s.kind === 'new') {
    if (targetVersion !== undefined) throw new Fault(422, 'VALIDATION');
    // Serialize checks against simultaneous drafts of the same outlet.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      fingerprint(s),
    ]);
    const { rows } =
      await db.query(`SELECT profile->'name'->>'original' AS name,profile->'address'->>'original' AS address
      FROM place p JOIN revision r ON r.id IN (p.working,p.published)
      ${citiesEnabled ? "WHERE NOT EXISTS (SELECT FROM place_city c WHERE c.place_id=p.id AND c.city_id<>'zhytomyr')" : ''}`);
    if (
      rows.some(
        (r) =>
          normalize(r.name) === normalize(s.name) &&
          normalize(r.address ?? '') === normalize(s.address),
      )
    )
      throw conflict();
    const text = (original: string) => ({
      original,
      translation: null,
      lang: s.lang,
    });
    id = randomUUID();
    const d = await validate(db, id, {
      name: text(s.name),
      address: text(s.address),
    });
    await db.query('INSERT INTO place(id,working) VALUES($1,$2)', [id, rev]);
    if (citiesEnabled) {
      // P15's new-place form explicitly collects an address in Zhytomyr.
      await checkCity(db, id, pilot, d);
      await assignCity(db, id, pilot);
    }
    await saveRevision(db, id, rev, d);
    version = 1;
  } else {
    if (s.field !== 'price' || s.priceMinor === null)
      throw new Fault(422, 'VALIDATION');
    id = s.placeId;
    const prev = await load(db, id);
    if (
      prev.version !== targetVersion ||
      prev.publishedRevisionId !== s.revisionId ||
      prev.hasPendingChanges
    )
      throw conflict();
    const next = complete(prev.working);
    const item = next.menu.sections
      .flatMap((v) => v.items)
      .find((v) => v.id === s.itemId);
    if (!item || item.priceMinor === s.priceMinor) throw conflict();
    item.priceMinor = s.priceMinor;
    for (const source of next.sources)
      if (source.scope === 'menu') source.checkedAt = null;
    await saveRevision(
      db,
      id,
      rev,
      await validate(db, id, next, complete(prev.working)),
    );
    await db.query(
      'UPDATE place SET working=$1,version=version+1,updated_at=now() WHERE id=$2',
      [rev, id],
    );
    version = prev.version + 1;
  }
  await db.query(
    'INSERT INTO change_log(actor,place_id,action,version) VALUES ($1,$2,$3,$4)',
    [actor, id, s.kind === 'new' ? 'create' : 'save', version],
  );
  return id;
}
export async function inbox(db: PoolClient, req: Request, actor: string) {
  const { id, action } = req.params;
  if (!suggestionsEnabled) throw missing();
  if (req.method === 'GET' && !id) {
    if (req.path === '/suggestions/places') {
      const q = req.query.q;
      if (typeof q !== 'string' || q.length > 140)
        throw new Fault(400, 'BAD_REQUEST');
      const { rows } = await db.query(
        `SELECT * FROM (${candidates}) c WHERE strpos(lower(concat_ws(' ',name,address)),lower($1))>0
          ORDER BY name,id LIMIT 30`,
        [q.trim()],
      );
      return { status: 200, body: { data: rows } };
    }
    const page = Number(req.query.page ?? 1);
    const status = req.query.status ?? 'pending';
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !['pending', 'closed'].includes(String(status))
    )
      throw new Fault(400, 'BAD_REQUEST');
    const { rows } = await db.query(
      `${projection} AND (s.status='pending')=$1 ORDER BY s.created_at DESC,s.id LIMIT 21 OFFSET $2`,
      [status === 'pending', (page - 1) * 20],
    );
    return {
      status: 200,
      body: { data: rows.slice(0, 20), meta: { hasMore: rows.length > 20 } },
    };
  }
  if (
    req.method !== 'POST' ||
    action !== 'review' ||
    !uuid.safeParse(id).success
  )
    throw missing();
  const parsed = decision.safeParse(req.body);
  if (!parsed.success) throw new Fault(422, 'VALIDATION');
  const d = parsed.data;
  const {
    rows: [ticket],
  } = await db.query<Ticket>(`${projection} AND s.id=$1 FOR UPDATE OF s`, [id]);
  if (!ticket) throw missing();
  if (ticket.status !== 'pending' || ticket.version !== d.expectedVersion)
    throw conflict();
  let target: string | null = null;
  if (d.action === 'draft')
    target = await createDraft(db, ticket, d.targetVersion, actor);
  if (d.action === 'merge') {
    const {
      rows: [p],
    } = await db.query('SELECT version FROM place WHERE id=$1 FOR SHARE', [
      d.targetId,
    ]);
    if (!p || p.version !== d.targetVersion) throw conflict();
    target = d.targetId;
  }
  const reason = d.action === 'reject' ? d.reason : null;
  const values = [ticket.id, d.action, target, reason];
  await db.query(
    'UPDATE suggestion SET version=version+1,status=$2,result_id=$3,reason=$4 WHERE id=$1',
    values,
  );
  await db.query(
    'INSERT INTO suggestion_log(ticket,action,result_id,reason,actor,version) VALUES($1,$2,$3,$4,$5,$6)',
    [...values, actor, ticket.version + 1],
  );
  return {
    status: 200,
    body: { data: { resultId: target, status: d.action } },
  };
}
