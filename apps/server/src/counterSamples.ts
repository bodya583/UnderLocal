import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { fixtureText as text } from '@underlocal/contracts/demo';
import { normalize, pilot } from '@underlocal/contracts/fynway';
import type { Draft } from '@underlocal/contracts/editor';
import { validate, review } from './edit.ts';
import { saveRevision } from './revision.ts';
import { assignCity, checkCity } from './cities.ts';
import { checkCounter } from './counters.ts';
import { dishesEnabled } from './dishes.ts';

const station = '32000000-0000-4000-8000-000000000000';
const address = text('Тестовий проїзд, 32', '32 Sample Lane');
const counters = [
  {
    id: '32000000-0000-4000-8000-000000000001',
    unit: 'bakery',
    name: text('Піч на розі', 'Corner Bakery'),
    point: { lat: 50.2684, lng: 28.6284 },
    bill: 16500,
    start: '08:00',
    end: '16:00',
    category: 'lunch',
  },
  {
    id: '32000000-0000-4000-8000-000000000002',
    unit: 'coffee',
    name: text('Кава з віконця', 'Window Coffee'),
    point: { lat: 50.2686, lng: 28.6289 },
    bill: 8500,
    start: '06:00',
    end: '21:00',
    category: 'coffee',
  },
];
export async function prepareCounters(db: PoolClient, hide: boolean) {
  const installed = (
    await db.query("SELECT to_regclass('food_counter') AS name")
  ).rows[0].name;
  if (hide) {
    if (!installed) throw Error();
    const r = await db.query(
      'UPDATE counter_station SET published=false WHERE id=$1 AND published',
      [station],
    );
    console.log('Station labels withdrawn:', r.rowCount);
    return;
  }
  if (!installed) {
    // Rehearse only on the normal demo schema with its existing role.
    const ready =
      await db.query(`SELECT 1 FROM pg_class WHERE oid='place'::regclass AND NOT relrowsecurity
   AND to_regclass('place_city') IS NOT NULL AND current_setting('server_version_num')::int>=150000
   AND EXISTS(SELECT FROM pg_roles WHERE rolname='fynway_app' AND NOT rolsuper AND NOT rolbypassrls)`);
    if (!ready.rowCount) throw Error();
    await db.query(
      readFileSync(
        new URL('../migrations/food-counters.sql', import.meta.url),
        'utf8',
      ),
    );
  }
  await db.query("SET LOCAL fynway.counters='on'");
  await db.query('LOCK TABLE place IN SHARE ROW EXCLUSIVE MODE');
  await db.query(
    `INSERT INTO counter_station(id,name,nonstop,published,checked_at,evidence)
   VALUES ($1,$2,true,true,now(),'PRIVATE synthetic station fixture') ON CONFLICT(id) DO NOTHING`,
    [station, text('Тестова 32', 'Sample 32')],
  );
  let added = 0;
  for (const s of counters) {
    if (
      (
        await db.query(
          'SELECT FROM food_counter WHERE place_id=$1 AND station_id=$2 AND unit=$3',
          [s.id, station, s.unit],
        )
      ).rowCount
    )
      continue;
    const name = normalize(s.name.original),
      addr = normalize(address.original);
    const existing = await db.query(
      `SELECT r.profile FROM place p JOIN revision r ON r.id IN (p.published,p.working)`,
    );
    if (
      existing.rows.some(
        (r) =>
          normalize(r.profile.name.original) === name &&
          normalize(r.profile.address?.original ?? '') === addr,
      )
    )
      throw Error('Existing outlet');
    const menu = s.unit === 'bakery';
    const rev = randomUUID();
    const draft: Draft = {
      name: s.name,
      address,
      kind: text('Їжа на АЗС', 'Petrol station food'),
      point: s.point,
      averageBillMinor: s.bill,
      categoryKeys: [s.category],
      hours: Array.from({ length: 7 }, (_, index) => ({
        weekday: index + 1,
        state: 'intervals',
        intervals: [{ start: s.start, end: s.end, endDayOffset: 0 }],
      })),
      ...(menu
        ? {
            menu: {
              kind: 'structured' as const,
              photo: null,
              sections: [
                {
                  title: text('З печі', 'From the oven'),
                  items: [
                    {
                      name: text('Пиріг із куркою', 'Chicken pie'),
                      portion: text('180 г', '180 g'),
                      priceMinor: 9500,
                      description: null,
                      photo: null,
                    },
                    {
                      name: text('Булочка з корицею', 'Cinnamon bun'),
                      portion: text('100 г', '100 g'),
                      priceMinor: 7000,
                      description: null,
                      photo: null,
                    },
                  ],
                },
              ],
            },
          }
        : {}),
      sources: (['profile', 'hours', 'bill', 'menu'] as const)
        .filter((scope) => menu || scope !== 'menu')
        .map((scope) => ({
          scope,
          kind: 'synthetic',
          reference: 'PRIVATE ' + s.unit + ' food check ' + scope,
          checkedAt: new Date().toISOString(),
          mediaPermission: false,
        })),
    };
    await db.query('INSERT INTO place(id,working) VALUES($1,$2)', [s.id, rev]);
    await db.query(
      `INSERT INTO food_counter(place_id,station_id,unit,approved_name,approved_address,lat,lng)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [s.id, station, s.unit, name, addr, s.point.lat, s.point.lng],
    );
    // Both sample dish names above have English equivalents. No recipe
    // or allergen details were supplied for either item.
    if (dishesEnabled && draft.menu) {
      const now = Date.now();
      for (const section of draft.menu.sections)
        for (const item of section.items)
          item.verification = {
            reference: 'PRIVATE synthetic translation / ' + item.name.original,
            translationReviewed: true,
            declaration: {
              checkedAt: new Date(now).toISOString(),
              expiresAt: new Date(now + 30 * 86400000).toISOString(),
              substances: {},
              vegan: 'unknown',
              crossContact: 'unknown',
            },
          };
    }
    const verified = await validate(db, s.id, draft);
    await checkCity(db, s.id, pilot, verified);
    await checkCounter(db, s.id, verified, true);
    review(verified);
    await assignCity(db, s.id, pilot);
    await saveRevision(db, s.id, rev, verified);
    await db.query(
      'UPDATE place SET published=working,published_at=now(),ever=true WHERE id=$1',
      [s.id],
    );
    added++;
  }
  if (added) await db.query('UPDATE catalogue SET version=version+1');
  console.log('Synthetic counters added:', added);
}
