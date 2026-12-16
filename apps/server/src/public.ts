import { profileFeatures, dishFeatures } from './features.ts';
import { offlineEnabled } from './pwa.ts';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  categoriesResponse,
  offlineCard,
  offlineLifetime,
  classifyMenu,
  placeResponse,
  menuResponse,
  detail,
  readSearch,
  searchPublished,
  uuid,
} from '@underlocal/contracts/fynway';
import { atomic, mode, Fault } from './db.ts';
import { sections } from './revision.ts';
import type { QueryResultRow } from 'pg';

export const guest = Router();
const meta = { mode };
guest.get('/ready', async (_req, res) => {
  await atomic(async () => {}, true);
  res.json({ data: { status: 'ok', mode } });
});
guest.use(
  rateLimit({
    windowMs: 60000,
    limit: 240,
    legacyHeaders: false,
    standardHeaders: 'draft-8',
    handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
  }),
);
// Only immutable seed revisions may be copied, even in demo mode.
function sampleRevisions(id: string) {
  if (/^00000000-0000-4000-8000-00000000000[12346]$/.test(id))
    return ['10', '80'].map(
      (prefix) => id.slice(0, -3) + prefix + id.slice(-1),
    );
  if (/^10000000-0000-4000-8000-0000000000[0-9]{2}$/.test(id))
    return ['3' + id.slice(1)];
  return [];
}
if (offlineEnabled)
  guest.get('/offline/places/:id', async (req, res) => {
    const id = uuid.safeParse(req.params.id);
    if (!id.success) throw new Fault(400, 'BAD_REQUEST');
    const data = await atomic(async (db) => {
      const {
        rows: [row],
      } = await db.query(
        `SELECT p.id, p.profile->'name' AS name, p.profile->'address' AS address,
              p.bill AS "averageBillMinor"
       FROM public_place p
       JOIN evidence e ON e.revision_id=p.revision_id AND e.scope='profile' AND e.kind='synthetic'
       WHERE p.id=$1 AND (p.bill IS NULL OR EXISTS (
         SELECT FROM evidence b WHERE b.revision_id=p.revision_id AND b.scope='bill' AND b.kind='synthetic'
       )) AND p.revision_id=ANY($2::uuid[])`,
        [id.data, sampleRevisions(id.data)],
      );
      if (!row) throw new Fault(404, 'NOT_FOUND');
      const now = Date.now();
      return offlineCard.parse({
        ...row,
        fetchedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + offlineLifetime).toISOString(),
      });
    }, true);
    res.json({ data });
  });

guest.get('/categories', async (_req, res) => {
  const data = await atomic(
    async (db) =>
      (
        await db.query(
          'SELECT key,label,illustration AS "illustrationKey", position AS "order" FROM category ORDER BY position,key',
        )
      ).rows,
    true,
  );
  res.json(categoriesResponse.parse({ data, meta }));
});
const iso = (s?: string) => (s ? new Date(s).toISOString() : null);
const projection = (withMenu = false) => `SELECT p.*,
  ${
    withMenu
      ? `(SELECT jsonb_agg(title) FROM menu_section WHERE revision_id=p.revision_id) AS menu_titles,
  (SELECT jsonb_agg(item->'name') FROM menu_item WHERE revision_id=p.revision_id) AS item_names,`
      : ''
  } (SELECT jsonb_agg(i.item->'features') FROM menu_item i WHERE i.revision_id=p.revision_id AND i.item ? 'features') AS dish_features FROM public_place p`;
function project(r: QueryResultRow) {
  const dishes = dishFeatures(r.revision_id, r.dish_features);
  const tags = [
    ...new Set([
      ...(profileFeatures(r.id, r.profile.features, r.revision_id) ?? []),
      ...dishes.flat(),
    ]),
  ];
  const {
    name,
    address,
    kind,
    description,
    temporaryClosed,
    hours,
    publicPhone,
    website,
    photos,
  } = r.profile;
  const c = r.checks ?? {};
  return detail.parse({
    id: r.id,
    revisionId: r.revision_id,
    publishedAt: r.published_at.toISOString(),
    zone: 'Europe/Kyiv',
    name,
    address,
    kind,
    description,
    temporaryClosed,
    hours,
    publicPhone,
    website,
    photos,
    point: { lat: r.lat, lng: r.lng },
    averageBillMinor: r.bill,
    currency: 'UAH',
    categoryKeys: r.keys,
    ...(tags.length ? { features: tags } : {}),
    ...(r.kind === 'structured' && 'menu_titles' in r
      ? {
          menuChoices: classifyMenu([
            ...(r.menu_titles ?? []),
            ...(r.item_names ?? []),
          ]),
        }
      : {}),
    ...(dishes.length ? { dishFeatures: dishes } : {}),
    distanceMeters: null,
    menuKind: r.kind,
    checks: {
      profileAt: iso(c.profile),
      billAt: iso(c.bill),
      hoursAt: iso(c.hours),
      menuAt: iso(c.menu),
    },
  });
}
guest.post('/places/search', async (req, res) => {
  if (!req.is('application/json')) throw new Fault(415, 'UNSUPPORTED_MEDIA');
  const parsed = readSearch(req.body);
  if ('error' in parsed) {
    res.status(422).json(parsed);
    return;
  }
  const s = parsed.data;
  res.json(
    await atomic(async (db, version) => {
      const { rows } = await db.query(
        `${projection(req.query.menuChoices === '1')} WHERE ($1::int IS NULL OR bill<=$1) AND ($2::text IS NULL OR $2=ANY(keys))`,
        [s.averageBillMaxMinor, s.category],
      );
      const places = rows.map(project);
      // F identifiers are searchable only on the synthetic records in the demo database.
      const fixture = mode === 'demo' && /^(test|тест) f[1-6]$/.test(s.q);
      if (fixture)
        return searchPublished(
          places.filter(
            (p) =>
              p.id === '00000000-0000-4000-8000-00000000000' + s.q.slice(-1),
          ),
          { ...s, q: '' },
          mode,
          version,
        );
      return searchPublished(places, s, mode, version);
    }, true),
  );
});
for (const menu of [false, true]) {
  guest.get('/places/:id' + (menu ? '/menu' : ''), async (req, res) => {
    const id = uuid.safeParse(req.params.id);
    if (!id.success) throw new Fault(400, 'BAD_REQUEST');
    res.json(
      await atomic(async (db) => {
        const {
          rows: [row],
        } = await db.query(projection() + ' WHERE p.id=$1', [id.data]);
        if (!row) throw new Fault(404, 'NOT_FOUND');
        if (!menu) return placeResponse.parse({ data: project(row), meta });
        return menuResponse.parse({
          data: {
            placeId: id.data,
            revisionId: row.revision_id,
            kind: row.kind,
            photo: row.photo,
            verifiedAt: iso(row.checks?.menu),
            currency: 'UAH',
            sections: await sections(db, row.revision_id),
          },
          meta,
        });
      }, true),
    );
  });
}
