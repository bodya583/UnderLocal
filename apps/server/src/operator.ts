import { profileFeatures } from './features.ts';
import { insertShowcase } from './showcase.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { categories } from '@underlocal/contracts/fynway';
import {
  publishedFixtures,
  fixtureText as text,
  fixtureId,
} from '@underlocal/contracts/demo';
import { pool, mode } from './db.ts';
import { saveRevision } from './revision.ts';

const db = await pool.connect();
async function migrate() {
  await db.query(
    'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  );
  const dir = new URL('../migrations/', import.meta.url);
  for (const name of readdirSync(dir)
    .filter((x) => /^\d+\.sql$/.test(x))
    .sort()) {
    if (
      (await db.query('SELECT 1 FROM migrations WHERE name=$1', [name]))
        .rowCount
    )
      continue;
    await db.query(readFileSync(new URL(name, dir), 'utf8'));
    if (name === '001.sql') {
      await db.query('INSERT INTO catalogue(mode) VALUES($1)', [mode]);
      for (const c of categories)
        await db.query('INSERT INTO category VALUES($1,$2,$3,$4)', [
          c.key,
          c.label,
          c.illustrationKey,
          c.order,
        ]);
    }
    await db.query('INSERT INTO migrations(name) VALUES($1)', [name]);
    console.log('Applied', name);
  }
  if (
    !(await db.query('SELECT 1 FROM catalogue WHERE mode=$1', [mode])).rowCount
  )
    throw Error('Mode mismatch');
}
const names: Record<string, string[]> = {
  '1': [
    'Жовток і хліб',
    'вул. Михайлівська, 12',
    'Бістро',
    'Bistro',
    'Сніданки',
    'Breakfast',
    'Тост з авокадо та яйцем пашот',
    'Avocado toast with a poached egg',
  ],
  '2': [
    'Чорне зерно',
    'вул. Київська, 28',
    'Кав’ярня',
    'Coffee shop',
    'Кава',
    'Coffee',
    'Еспресо',
    'Espresso',
  ],
  '3': ['Крем і крихта', 'вул. Перемоги, 7', 'Кондитерська', 'Patisserie'],
  '4': [
    'Тісто',
    'вул. Велика Бердичівська, 41',
    'Траторія',
    'Trattoria',
    'Паста',
    'Pasta',
    'Тальятеле з томатами',
    'Tomato tagliatelle',
  ],
  '6': ['Друга хвиля', 'вул. Михайлівська, 12', 'Кав’ярня', 'Coffee shop'],
};
async function seed(expanded = false) {
  const target = await db.query(
    "SELECT 1 FROM catalogue WHERE mode='demo' AND current_database() LIKE 'fynway_demo%'",
  );
  if (!target.rowCount || mode !== 'demo' || process.env.PGHOST !== '127.0.0.1')
    throw Error('Demo target required');
  let changed = false;
  for (const { place: p, menu: m } of publishedFixtures()) {
    const n = p.id.slice(-1);
    const working = n === '6' ? randomUUID() : p.revisionId;
    const added = await db.query(
      'INSERT INTO place(id,working,published,published_at,ever) VALUES($1,$2,$3,$4,true) ON CONFLICT DO NOTHING',
      [p.id, working, p.revisionId, p.publishedAt],
    );
    if (!added.rowCount) continue;
    changed = true;
    const [title, address, kind, en, section, sectionEn, item, itemEn] =
      names[n];
    const data = {
      name: text(title),
      address: text(address),
      kind: text(kind, en),
      point: p.point,
      categoryKeys: p.categoryKeys,
      features: profileFeatures(p.id),
      temporaryClosed: p.temporaryClosed,
      hours: p.hours,
      averageBillMinor: p.averageBillMinor,
      menu: {
        kind: m.kind,
        photo: m.photo,
        sections: m.sections.map((s) => ({
          ...s,
          title: text(section, sectionEn),
          items: s.items.map((i) => ({ ...i, name: text(item, itemEn) })),
        })),
      },
      sources: (['profile', 'bill', 'hours', 'menu'] as const).map((scope) => ({
        scope,
        checkedAt: p.checks[(scope + 'At') as keyof typeof p.checks],
        reference: 'PRIVATE fixture ' + n,
        kind: 'synthetic' as const,
        mediaPermission: true,
      })),
    };
    await saveRevision(db, p.id, p.revisionId, data);
    if (n === '6')
      await saveRevision(db, p.id, working, {
        ...data,
        name: text('PRIVATE чернетка F6'),
        averageBillMinor: 10000,
      });
  }
  const id = fixtureId(5),
    rev = fixtureId(105);
  if (
    (
      await db.query(
        'INSERT INTO place(id,working) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [id, rev],
      )
    ).rowCount
  )
    await saveRevision(db, id, rev, {
      name: text('PRIVATE F5'),
      categoryKeys: ['coffee'],
      averageBillMinor: 5000,
      point: { lat: 50.251, lng: 28.65 },
      sources: [
        {
          scope: 'profile',
          kind: 'synthetic',
          reference: 'PRIVATE F5',
          checkedAt: null,
          mediaPermission: false,
        },
      ],
    });
  if (expanded) {
    const added = await insertShowcase(db);
    changed ||= added > 0;
    console.log('Added showcase places:', added);
  }
  if (changed) await db.query('UPDATE catalogue SET version=version+1');
  console.log(changed ? 'Inserted synthetic places' : 'No changes');
}
try {
  await db.query('BEGIN');
  await db.query('SELECT pg_advisory_xact_lock(542392)');
  if (process.argv[2] === 'migrate') await migrate();
  else if (process.argv[2] === 'showcase') await seed(true);
  else if (process.argv[2] === 'seed') await seed();
  else if (process.argv[2] === 'purge-notes' && mode === 'demo')
    await db.query(
      "UPDATE owner_claim SET note=NULL WHERE note IS NOT NULL AND closed<now()-interval '30 days'",
    );
  else throw Error('Unknown operation');
  await db.query('COMMIT');
} catch (e) {
  await db.query('ROLLBACK');
  console.error(
    'Operation rejected',
    e instanceof Error && 'code' in e ? e.code : 'check target and mode',
  );
  process.exitCode = 1;
} finally {
  db.release();
  await pool.end();
}
