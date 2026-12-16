import { dishFeatures } from './features.ts';
import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { draft, type Draft } from '@underlocal/contracts/editor';
export function complete(input: Draft) {
  const value = draft.parse(input);
  return {
    description: null,
    kind: null,
    publicPhone: null,
    website: null,
    address: null,
    temporaryClosed: false,
    photos: [],
    averageBillMinor: null,
    point: null,
    categoryKeys: [],
    features: [],
    sources: [],
    hours: Array.from({ length: 7 }, (_, i) => ({
      weekday: i + 1,
      state: 'unknown' as const,
      intervals: [],
    })),
    ...value,
    menu: {
      kind: value.menu?.kind ?? 'none',
      photo: value.menu?.photo ?? null,
      sections: (value.menu?.sections ?? []).map((s) => ({
        ...s,
        id: s.id ?? randomUUID(),
        items: s.items.map((item) => ({
          ...item,
          id: item.id ?? randomUUID(),
        })),
      })),
    },
  };
}
export async function saveRevision(
  db: PoolClient,
  place: string,
  id: string,
  input: Draft,
) {
  const { point, averageBillMinor, categoryKeys, sources, menu, ...profile } =
    complete(input);
  await db.query(
    'INSERT INTO revision(id,place_id,profile,lat,lng,bill,kind,photo) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [
      id,
      place,
      profile,
      point?.lat,
      point?.lng,
      averageBillMinor,
      menu.kind,
      menu.photo,
    ],
  );
  for (const [i, key] of categoryKeys.entries())
    await db.query('INSERT INTO place_category VALUES($1,$2,$3)', [id, key, i]);
  for (const s of sources)
    await db.query('INSERT INTO evidence VALUES($1,$2,$3,$4,$5,$6)', [
      id,
      s.scope,
      s.kind,
      s.reference,
      s.checkedAt,
      s.mediaPermission,
    ]);
  for (const [i, s] of menu.sections.entries()) {
    await db.query('INSERT INTO menu_section VALUES($1,$2,$3,$4)', [
      id,
      s.id,
      i,
      s.title,
    ]);
    for (const [j, { id: itemId, priceMinor, ...item }] of s.items.entries())
      await db.query('INSERT INTO menu_item VALUES($1,$2,$3,$4,$5,$6)', [
        id,
        itemId,
        s.id,
        j,
        item,
        priceMinor,
      ]);
  }
}
export async function sections(db: PoolClient, id: string) {
  const rows = await db.query(
    `SELECT s.id,s.title,jsonb_agg(i.item||jsonb_build_object('id',i.id,'priceMinor',i.price) ORDER BY i.position) AS items
 FROM menu_section s JOIN menu_item i ON i.revision_id=s.revision_id AND i.section_id=s.id
 WHERE s.revision_id=$1 GROUP BY s.id,s.revision_id,s.position,s.title ORDER BY s.position`,
    [id],
  );
  const sample = dishFeatures(id, null)[0];
  if (sample && rows.rows[0]?.items[0])
    rows.rows[0].items[0].features ??= sample;
  return rows.rows;
}
