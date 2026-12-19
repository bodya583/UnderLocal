import express, { type Request, type Router } from 'express';
import type { PoolClient } from 'pg';
import { uuid, type ReviewedPhoto } from '@underlocal/contracts/fynway';
import { photoApproval } from '@underlocal/contracts/editor';
import { mode, atomic, Fault } from './db.ts';
import { processPhoto } from './photoProcessing.ts';

export const mediaEnabled =
  mode === 'demo' &&
  !process.env.FYNWAY_SPRINT_HOST &&
  process.env.FYNWAY_MEDIA === '1';
const notFound = () => new Fault(404, 'NOT_FOUND');
function id(value: unknown) {
  const r = uuid.safeParse(value);
  if (!r.success) throw new Fault(400, 'BAD_REQUEST');
  return r.data;
}
const fields = 'id,item_id AS "itemId",width,height,status,alt,rights';
type Authorize = (db: PoolClient, req: Request, actor: string) => Promise<void>;
export function mountPhotoInbox(router: Router, authorize: Authorize) {
  // The team router authenticates the session and checks the request origin
  // before reading bytes. Check again after decoding, in the write transaction.
  router.post(
    '/media/:place/upload',
    express.raw({
      type: ['image/jpeg', 'image/png'],
      limit: '5mb',
      inflate: false,
    }),
    async (req, res) => {
      const place = id(req.params.place),
        item = req.query.item === undefined ? null : id(req.query.item);
      const file = await processPhoto(req.body, req.get('content-type')!);
      if (req.destroyed && !req.complete) return;
      const data = await atomic(async (db) => {
        await authorize(db, req, res.locals.actor);
        const allowed = await db.query(
          'SELECT 1 FROM place p WHERE p.id=$1 AND ($2::uuid IS NULL OR EXISTS(SELECT 1 FROM menu_item i WHERE i.revision_id=p.working AND i.id=$2)) FOR UPDATE',
          [place, item],
        );
        if (!allowed.rowCount) throw notFound();
        const {
          rows: [limit],
        } = await db.query(
          'SELECT count(*) AS n FROM photo_asset WHERE place_id=$1 AND deleted_at IS NULL',
          [place],
        );
        if (+limit.n >= 64) throw new Fault(409, 'PHOTO_LIMIT');
        if (res.destroyed) throw new Fault(400, 'BAD_REQUEST');
        const inserted = await db.query(
          `INSERT INTO photo_asset(place_id,item_id,uploader,width,height,preview,picture)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${fields}`,
          [
            place,
            item,
            res.locals.actor,
            file.width,
            file.height,
            file.preview,
            file.picture,
          ],
        );
        return inserted.rows[0];
      });
      res.status(201).json({ data });
    },
  );
  router.get('/media/:place', async (req, res) => {
    const place = id(req.params.place);
    const data = await atomic(
      async (db) =>
        (
          await db.query(
            `SELECT ${fields} FROM photo_asset WHERE place_id=$1 AND status<>'expired'
    AND (deleted_at IS NULL OR deleted_at>now()-interval '7 days')
    ORDER BY deleted_at NULLS FIRST,created_at DESC LIMIT 80`,
            [place],
          )
        ).rows,
      true,
    );
    res.json({ data });
  });
  router.get('/media/:asset/preview', async (req, res) => {
    const asset = id(req.params.asset);
    const preview = await atomic(
      async (db) =>
        (
          await db.query(
            'SELECT preview FROM photo_asset WHERE id=$1 AND deleted_at IS NULL',
            [asset],
          )
        ).rows[0]?.preview,
      true,
    );
    if (!preview) throw notFound();
    res.type('image/webp').send(preview);
  });
  router.post(
    '/media/:asset/:action',
    express.json({ limit: '8kb' }),
    async (req, res) => {
      const asset = id(req.params.asset),
        action = req.params.action;
      if (!['approve', 'reject', 'revoke'].includes(action)) throw notFound();
      const data = await atomic(async (db) => {
        await authorize(db, req, res.locals.actor);
        let result;
        if (action === 'approve') {
          const parsed = photoApproval.safeParse(req.body);
          if (!parsed.success)
            throw new Fault(422, 'VALIDATION', [
              {
                path: parsed.error.issues[0].path.join('.') || 'photo',
                code: 'FORMAT',
              },
            ]);
          const { alt, rights } = parsed.data;
          result = await db.query(
            `UPDATE photo_asset SET status='approved',reviewer=$2,reviewed_at=now(),alt=$3,rights=$4
       WHERE id=$1 AND status='pending' RETURNING ${fields}`,
            [asset, res.locals.actor, alt, rights],
          );
        } else {
          if (!req.body || Object.keys(req.body).length)
            throw new Fault(400, 'BAD_REQUEST');
          result = await db.query(
            `UPDATE photo_asset SET status=$3,reviewer=$2,reviewed_at=now(),deleted_at=now(),
        alt=NULL,rights=NULL,preview=NULL,picture=NULL WHERE id=$1 AND status=$4 RETURNING ${fields}`,
            [
              asset,
              res.locals.actor,
              action === 'reject' ? 'rejected' : 'revoked',
              action === 'reject' ? 'pending' : 'approved',
            ],
          );
          if (action === 'revoke' && result.rowCount)
            await db.query('UPDATE catalogue SET version=version+1');
        }
        if (!result.rowCount) throw new Fault(409, 'INVALID_TRANSITION');
        return result.rows[0];
      });
      res.json({ data });
    },
  );
}
export function mountPhotoReader(router: Router) {
  router.get('/media/:asset/:size', async (req, res) => {
    const asset = id(req.params.asset),
      size = req.params.size;
    if (size !== 'preview' && size !== 'picture') throw notFound();
    const bytes = await atomic(
      async (db) =>
        (
          await db.query(
            `SELECT a.${size} AS bytes FROM photo_asset a JOIN public_place p ON p.id=a.place_id
  WHERE a.id=$1 AND a.status='approved' AND a.deleted_at IS NULL
  AND (p.profile->'photoIds') ? a.id::text
  AND (a.item_id IS NULL OR EXISTS(SELECT 1 FROM menu_item i WHERE i.revision_id=p.revision_id AND i.id=a.item_id))`,
            [asset],
          )
        ).rows[0]?.bytes,
      true,
    );
    if (!bytes) throw notFound();
    res.type('image/webp').send(bytes);
  });
}
// Keep the old query valid on installations where 006 has not been applied.
export const photoProjection = mediaEnabled
  ? `
 (SELECT jsonb_agg(jsonb_build_object('assetId',a.id,'assetKey','photo-'||a.id::text,'width',a.width,
 'height',a.height,'alt',a.alt,'itemId',a.item_id) ORDER BY ref.ord)
 FROM jsonb_array_elements_text(p.profile->'photoIds') WITH ORDINALITY ref(id,ord)
 JOIN photo_asset a ON a.id=ref.id::uuid AND a.place_id=p.id AND a.status='approved' AND a.deleted_at IS NULL) AS approved_photos,`
  : '';
export function photosFor(
  assets: (ReviewedPhoto & { itemId: string | null })[] | null | undefined,
  itemId: string | null = null,
) {
  return (assets ?? [])
    .filter((a) => a.itemId === itemId)
    .map(({ itemId: _, ...photo }) => photo);
}
export async function authorizedLinks(
  db: PoolClient,
  place: string,
  ids: string[],
  itemIds: Set<string>,
  strict: boolean,
) {
  if (!ids.length) return [];
  const { rows } = await db.query(
    "SELECT id,item_id FROM photo_asset WHERE place_id=$1 AND id=ANY($2::uuid[]) AND status='approved' AND deleted_at IS NULL ORDER BY id FOR SHARE",
    [place, ids],
  );
  const seen = new Set<string>();
  let covers = 0;
  const kept = ids.filter((key) => {
    const entry = rows.find((r) => r.id === key);
    if (!entry) return false;
    if (!entry.item_id) return ++covers <= 8;
    if (!itemIds.has(entry.item_id) || seen.has(entry.item_id)) return false;
    seen.add(entry.item_id);
    return true;
  });
  if (strict && kept.length !== ids.length)
    throw new Fault(422, 'VALIDATION', [
      { path: 'photoIds', code: 'UNVERIFIED' },
    ]);
  return kept;
}
