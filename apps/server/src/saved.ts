import type { PoolClient } from 'pg';
import { verify } from 'argon2';
import { savedChange, deleteGuest } from '@underlocal/contracts/editor';
import { Fault } from './db.ts';

// All changes, including imports, serialize on the signed-in guest's revision.
export async function saved(db: PoolClient, member: string, input?: unknown) {
  const account = (
    await db.query(
      'SELECT version,login FROM guest_user WHERE id=$1 AND active FOR UPDATE',
      [member],
    )
  ).rows[0];
  if (!account) throw new Fault(401, 'SESSION_EXPIRED');
  const { version, login } = account;
  const list = async () => {
    const { rows } = await db.query<{ id: string; removed: number | null }>(
      'SELECT place_id AS id,removed_at_version AS removed FROM saved_place WHERE member=$1 ORDER BY position',
      [member],
    );
    return {
      ids: rows.filter((r) => r.removed === null).map((r) => r.id),
      removed: rows.filter((r) => r.removed !== null).map((r) => r.id),
    };
  };
  const current = await list();
  if (input === undefined) return { member, login, version, ...current };
  const parsed = savedChange.safeParse(input);
  if (!parsed.success) throw new Fault(422, 'VALIDATION');
  const change = parsed.data;
  if (change.expectedVersion !== version)
    throw new Fault(409, 'VERSION_CONFLICT');
  const next = version + 1;
  let changed = 0;
  if (change.kind === 'add' || change.kind === 'import') {
    // An import may never bring back a place that this account explicitly removed.
    const incoming =
      change.kind === 'add'
        ? [change.id]
        : [...new Set(change.ids)].filter(
            (id) => !current.removed.includes(id),
          );
    const additions = incoming.filter((id) => !current.ids.includes(id));
    if (current.ids.length + additions.length > 100)
      throw new Fault(409, 'LIST_FULL');
    if (additions.length) {
      const published = await db.query(
        'SELECT id FROM place WHERE id=ANY($1::uuid[]) AND published IS NOT NULL FOR SHARE',
        [additions],
      );
      if (published.rowCount !== additions.length)
        throw new Fault(404, 'NOT_FOUND');
      await db.query(
        `INSERT INTO saved_place(member,place_id,position)
    SELECT $1,entry.id,$3::bigint*4+entry.ord FROM unnest($2::uuid[]) WITH ORDINALITY entry(id,ord)
    ON CONFLICT(member,place_id) DO UPDATE SET removed_at_version=NULL,position=excluded.position`,
        [member, additions, next],
      );
      changed = additions.length;
    }
  } else if (change.kind === 'undo') {
    changed =
      (
        await db.query(
          'UPDATE saved_place SET removed_at_version=NULL WHERE member=$1 AND removed_at_version=$2',
          [member, version],
        )
      ).rowCount ?? 0;
  } else {
    changed =
      (
        await db.query(
          'UPDATE saved_place SET removed_at_version=$2 WHERE member=$1 AND removed_at_version IS NULL AND ($3::uuid IS NULL OR place_id=$3)',
          [member, next, change.kind === 'remove' ? change.id : null],
        )
      ).rowCount ?? 0;
  }
  if (!changed) return { member, login, version, ...current };
  await db.query('UPDATE guest_user SET version=$2 WHERE id=$1', [
    member,
    next,
  ]);
  return { member, login, version: next, ...(await list()) };
}
export async function deleteAccount(
  db: PoolClient,
  member: string,
  data: unknown,
) {
  const parsed = deleteGuest.safeParse(data);
  if (!parsed.success) throw new Fault(422, 'VALIDATION');
  const user = (
    await db.query(
      'SELECT hash FROM guest_user WHERE id=$1 AND active FOR UPDATE',
      [member],
    )
  ).rows[0];
  if (!user || !(await verify(user.hash, parsed.data.password)))
    throw new Fault(401, 'INVALID_CREDENTIALS');
  await db.query('DELETE FROM guest_user WHERE id=$1', [member]);
}
