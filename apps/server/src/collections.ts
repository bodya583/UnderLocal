import type { PoolClient } from 'pg';
import { createHash, randomBytes } from 'node:crypto';
import { sharedAction, type SharedGroup } from '@underlocal/contracts/fynway';
import { Fault } from './db.ts';
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const missing = () => new Fault(404, 'NOT_FOUND');
const capacity = () => new Fault(409, 'COLLECTION_LIMIT');
export async function collections(
  db: PoolClient,
  actor: string,
  body?: unknown,
) {
  let invitation: string | undefined;
  if (body !== undefined) {
    const action = sharedAction.safeParse(body);
    if (!action.success) throw new Fault(422, 'VALIDATION');
    const a = action.data;
    if (a.action === 'create' || a.action === 'join') {
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [actor]);
      const limit = await db.query(
        'SELECT 1 FROM collection_member WHERE member=$1 OFFSET 14 LIMIT 1',
        [actor],
      );
      let id: string;
      if (a.action === 'create') {
        if (limit.rowCount) throw capacity();
        id = (
          await db.query(
            'INSERT INTO shared_collection(label,owner_id) VALUES($1,$2) RETURNING id',
            [a.name, actor],
          )
        ).rows[0].id;
        await db.query(
          'INSERT INTO collection_place SELECT $1,p.id,now() FROM public_place p WHERE p.id=ANY($2::uuid[])',
          [id, a.ids],
        );
      } else {
        const row = (
          await db.query(
            'SELECT id FROM shared_collection WHERE invite_hash=$1 AND expires>now() FOR UPDATE',
            [hash(a.token)],
          )
        ).rows[0];
        if (!row) throw missing();
        id = row.id;
        const existing = await db.query(
          'SELECT member FROM collection_member WHERE collection_id=$1',
          [id],
        );
        if (
          !existing.rows.some((m) => m.member === actor) &&
          (limit.rowCount || existing.rows.length >= 12)
        )
          throw capacity();
      }
      await db.query(
        'INSERT INTO collection_member VALUES($1,$2) ON CONFLICT DO NOTHING',
        [id, actor],
      );
    } else {
      const row = (
        await db.query(
          'SELECT owner_id FROM shared_collection WHERE id=$1 FOR UPDATE',
          [a.id],
        )
      ).rows[0];
      if (
        !row ||
        !(
          await db.query(
            'SELECT 1 FROM collection_member WHERE member=$1 AND collection_id=$2',
            [actor, a.id],
          )
        ).rowCount
      )
        throw missing();
      const owner = row.owner_id === actor;
      if (a.action === 'add') {
        if (
          (
            await db.query(
              'SELECT 1 FROM collection_place WHERE collection_id=$1 OFFSET 99 LIMIT 1',
              [a.id],
            )
          ).rowCount
        )
          throw capacity();
        if (
          !(await db.query('SELECT 1 FROM public_place WHERE id=$1', [a.place]))
            .rowCount
        )
          throw missing();
        await db.query(
          'INSERT INTO collection_place(collection_id,place_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [a.id, a.place],
        );
      } else if (a.action === 'remove')
        await db.query(
          'DELETE FROM collection_place WHERE collection_id=$1 AND place_id=$2',
          [a.id, a.place],
        );
      else if (a.action === 'leave' && !owner)
        await db.query(
          'DELETE FROM collection_member WHERE collection_id=$1 AND member=$2',
          [a.id, actor],
        );
      else if (!owner || a.action === 'leave')
        throw new Fault(403, 'FORBIDDEN');
      else if (a.action === 'delete')
        await db.query('DELETE FROM shared_collection WHERE id=$1', [a.id]);
      else if (a.action === 'rename')
        await db.query('UPDATE shared_collection SET label=$2 WHERE id=$1', [
          a.id,
          a.name,
        ]);
      else if (a.action === 'private') {
        await db.query(
          'UPDATE shared_collection SET invite_hash=NULL,expires=NULL WHERE id=$1',
          [a.id],
        );
        await db.query(
          'DELETE FROM collection_member WHERE collection_id=$1 AND member<>$2',
          [a.id, actor],
        );
      } else if (a.action === 'invite') {
        invitation = randomBytes(24).toString('hex');
        await db.query(
          "UPDATE shared_collection SET invite_hash=$2,expires=now()+interval '7 days' WHERE id=$1",
          [a.id, hash(invitation)],
        );
      }
    }
  }
  const { rows } = await db.query<SharedGroup>(
    `SELECT c.id,c.label AS name,c.owner_id=$1 AS owner,
 (SELECT count(*)::int FROM collection_member cm WHERE cm.collection_id=c.id) AS members,
 COALESCE((SELECT json_agg(json_build_object('id',p.id,'name',p.profile->'name'->>'original') ORDER BY cp.added_at DESC,p.id)
 FROM collection_place cp JOIN public_place p ON p.id=cp.place_id WHERE cp.collection_id=c.id),'[]') AS venues
 FROM shared_collection c JOIN collection_member m ON m.collection_id=c.id WHERE m.member=$1 ORDER BY c.created_at DESC`,
    [actor],
  );
  return { member: actor, groups: rows, invitation };
}
