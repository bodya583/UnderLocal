import {
  cities,
  cityId,
  normalize,
  pilot,
  withinCity,
  type CityId,
  type Point,
} from '@underlocal/contracts/fynway';
import type { PoolClient } from 'pg';
import { Fault, mode } from './db.ts';

// The only expansion in this build is a synthetic local exercise.
export const citiesEnabled =
  mode === 'demo' &&
  process.env.FYNWAY_CITIES === '1' &&
  !process.env.FYNWAY_SPRINT_HOST &&
  process.env.PGHOST === '127.0.0.1' &&
  !!process.env.PGDATABASE?.startsWith('fynway_demo');

export const placeCityColumn = citiesEnabled
  ? '(SELECT c.city_id FROM place_city c WHERE c.place_id=p.id) AS "cityId",'
  : '';

export async function searchArea(
  db: PoolClient,
  parameter: '$1' | '$3' = '$3',
) {
  if (citiesEnabled)
    return ` AND EXISTS(SELECT FROM place_city c WHERE c.place_id=p.id AND c.city_id=${parameter})`;
  // Old databases can still run the single-city application without migration 014.
  if (
    mode === 'demo' &&
    (await db.query("SELECT to_regclass('place_city') AS name")).rows[0].name
  )
    return " AND NOT EXISTS(SELECT FROM place_city c WHERE c.place_id=p.id AND c.city_id<>'zhytomyr')";
  return '';
}

export async function counts(db: PoolClient) {
  const { rows } = await db.query(
    'SELECT c.city_id,count(*)::int AS total FROM place_city c JOIN public_place p ON p.id=c.place_id GROUP BY c.city_id',
  );
  return Object.values(cities).map((city) => ({
    ...city,
    total: rows.find((row) => row.city_id === city.id)?.total ?? 0,
  }));
}

function bad(code: 'REQUIRED' | 'RANGE' | 'DUPLICATE' | 'FORMAT'): never {
  throw new Fault(422, 'VALIDATION', [{ path: 'cityId', code }]);
}
export async function assignCity(db: PoolClient, id: string, city: CityId) {
  await db.query('INSERT INTO place_city(place_id,city_id) VALUES($1,$2)', [
    id,
    cityId.parse(city),
  ]);
}
type Outlet = {
  name: { original: string };
  address?: { original: string } | null;
  point?: Point | null;
};
export async function checkCity(
  db: PoolClient,
  id: string,
  selected: CityId | null | undefined,
  draft: Outlet,
) {
  if (!selected) bad('REQUIRED');
  if (draft.point && !withinCity(selected, draft.point)) bad('RANGE');
  if (!draft.address) return;
  const name = normalize(draft.name.original),
    address = normalize(draft.address.original);
  // Serialize only identical outlets. A chain can have several branches.
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
    JSON.stringify([selected, name, address]),
  ]);
  const { rows } = await db.query(
    `SELECT r.profile->'name'->>'original' AS name,r.profile->'address'->>'original' AS address
 FROM place_city c JOIN place p ON c.place_id=p.id JOIN revision r ON r.id IN(p.working,p.published)
 WHERE c.city_id=$1 AND p.id<>$2`,
    [selected, id],
  );
  if (
    rows.some(
      (r) =>
        normalize(r.name) === name && normalize(r.address ?? '') === address,
    )
  )
    bad('DUPLICATE');
}

// Only the known synthetic seed revisions can be backfilled automatically.
// All other legacy rows require a team member to review each place explicitly.
export async function migratePilot(db: PoolClient, undo: boolean) {
  await db.query('LOCK TABLE place_city IN SHARE ROW EXCLUSIVE MODE');
  let changed = 0;
  if (undo) {
    changed =
      (await db.query('DELETE FROM place_city WHERE migrated')).rowCount ?? 0;
  } else {
    const { rows } =
      await db.query(`SELECT p.id,r.id AS revision,r.lat,r.lng,r.profile
 FROM place p JOIN revision r ON r.id=p.published JOIN evidence e ON e.revision_id=r.id AND e.scope='profile'
 WHERE e.kind='synthetic' AND e.checked_at IS NOT NULL AND e.checked_at<=now()
 AND NOT EXISTS(SELECT FROM place_city c WHERE c.place_id=p.id)`);
    for (const row of rows) {
      const { id, revision } = row;
      const seed =
        /^00000000-0000-4000-8000-00000000000[12346]$/.test(id) &&
        ['10', '80'].some(
          (prefix) => revision === id.slice(0, -3) + prefix + id.slice(-1),
        );
      const showcase =
        /^10000000-0000-4000-8000-0000000000(0[1-9]|1[0-9]|2[0-5])$/.test(id) &&
        revision === '3' + id.slice(1);
      if ((seed || showcase) && withinCity(pilot, row)) {
        // A manual assignment may already occupy this name and address.
        // Leave ambiguous entries for the team instead of duplicating them.
        try {
          await checkCity(db, id, pilot, row.profile);
        } catch (err) {
          if (err instanceof Fault && err.fields?.[0]?.code === 'DUPLICATE') {
            console.log('Skipped conflicting pilot fixture:', id);
            continue;
          }
          throw err;
        }
        await db.query(
          'INSERT INTO place_city(place_id,city_id,migrated) VALUES($1,$2,true)',
          [id, pilot],
        );
        changed++;
      }
    }
  }
  if (changed) await db.query('UPDATE catalogue SET version=version+1');
  console.log('Pilot city assignments changed:', changed);
}
