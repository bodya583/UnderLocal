import type { PoolClient } from 'pg';
import {
  defaults,
  preferencesUpdate,
  type Preferences,
} from '@underlocal/contracts/fynway';
import { Fault } from './db.ts';
import { reviewsEnabled, publicReply } from './reviews.ts';
export async function profile(
  db: PoolClient,
  member: string,
  body?: unknown,
  details = false,
) {
  if (body !== undefined) {
    const change = preferencesUpdate.safeParse(body);
    if (!change.success) throw new Fault(422, 'VALIDATION');
    const { version, settings } = change.data;
    if (!settings.history) {
      settings.recent = [];
      settings.searches = [];
      settings.reports = [];
    }
    if (!settings.presets.some((p) => p.name === settings.preferred))
      delete settings.preferred;
    for (const group of [settings.presets, settings.collections]) {
      if (new Set(group.map((p) => p.name.toLowerCase())).size !== group.length)
        throw new Fault(422, 'VALIDATION');
    }
    const values = [member, JSON.stringify(settings), version];
    const write = version
      ? await db.query(
          'UPDATE guest_preferences SET preferences=$2,version=version+1 WHERE member=$1 AND version=$3',
          values,
        )
      : await db.query(
          'INSERT INTO guest_preferences(member,preferences) VALUES($1,$2) ON CONFLICT DO NOTHING',
          values.slice(0, 2),
        );
    if (!write.rowCount) throw new Fault(409, 'CONFLICT');
  }
  const {
    rows: [stored],
  } = await db.query<{ version: number; settings: Preferences }>(
    'SELECT version,preferences AS settings FROM guest_preferences WHERE member=$1',
    [member],
  );
  const { settings, version } = stored ?? { settings: defaults, version: 0 };
  const reviews =
    details && reviewsEnabled
      ? (
          await db.query(
            `SELECT r.place_id AS id,r.score,r.body AS text,r.state,r.updated,${publicReply},r.photo IS NOT NULL AS photo FROM place_review r JOIN public_place p ON p.id=r.place_id WHERE author=$1 ORDER BY r.updated DESC LIMIT 100`,
            [member],
          )
        ).rows
      : [];
  const ids = [
    ...(settings.reports ?? []).map((r) => r.id).filter(Boolean),
    ...settings.visited,
    ...settings.wanted,
    ...settings.recent,
    ...settings.collections.flatMap((c) => c.ids),
    ...reviews.map((r) => r.id),
  ];
  const names =
    details && ids.length
      ? (
          await db.query(
            "SELECT id,profile->'name'->>'original' AS name FROM public_place WHERE id=ANY($1::uuid[])",
            [ids],
          )
        ).rows
      : [];
  const suggestions = details
    ? (
        await db.query(
          `WITH saved AS (
       SELECT p.id,p.keys FROM saved_place s JOIN public_place p ON p.id=s.place_id
       WHERE s.member=$1 AND s.removed_at_version IS NULL
     )
     SELECT p.id,p.profile->'name'->>'original' AS name
     FROM public_place p JOIN saved s ON p.keys && s.keys
     WHERE NOT EXISTS (SELECT 1 FROM saved f WHERE f.id=p.id)
       AND NOT (p.id=ANY($2::uuid[]))
     GROUP BY p.id,p.profile->'name'->>'original'
     ORDER BY count(*) DESC, p.id LIMIT 4`,
          [member, [...settings.visited, ...settings.wanted]],
        )
      ).rows
    : [];
  return {
    suggestions,
    member,
    settings,
    version,
    reviews,
    names: Object.fromEntries(names.map((r) => [r.id, r.name])),
  };
}
