import {
  mediaEnabled,
  mountPhotoReader,
  photosFor,
  photoProjection,
} from './media.ts';
import {
  citiesEnabled,
  placeCityColumn,
  counts,
  searchArea,
} from './cities.ts';
import { routingEnabled, mountRouting } from './routing.ts';
import { guestTrails, trailsEnabled } from './trails.ts';
import { counterColumn, exposeCounter } from './counters.ts';
import {
  cities,
  localVenues,
  cityId,
  type CityId,
} from '@underlocal/contracts/fynway';
import { waitEnabled, mountWait } from './wait.ts';
import { reviewsEnabled, mountReviewFeed, attachRatings } from './reviews.ts';
import { calendarEnabled, publicCalendar } from './calendar.ts';
import { menuOrigin, publishedAccess, mountMenuQr } from './menuLinks.ts';
import { amenitiesEnabled, publicAmenities } from './amenities.ts';
import { amenityCoverage, amenityKeys } from '@underlocal/contracts/fynway';
import { dishesEnabled, publicDish } from './dishes.ts';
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
  searchesMenu,
  searchPublished,
  uuid,
} from '@underlocal/contracts/fynway';
import { atomic, mode, Fault, countersEnabled } from './db.ts';
import { sections } from './revision.ts';
import type { QueryResultRow } from 'pg';

export const guest = Router();
const meta = { mode };
guest.get('/ready', async (_req, res) => {
  await atomic(async (db) => {
    if (
      mode === 'demo' &&
      process.env.FYNWAY_GUEST_ACCOUNTS !== '0' &&
      process.env.FYNWAY_PROFILE === '1'
    ) {
      await db.query(
        'SELECT p.preferences, c.label, m.member, v.place_id FROM guest_preferences p, shared_collection c, collection_member m, collection_place v LIMIT 0',
      );
    }
    if (reviewsEnabled)
      await db.query(
        'SELECT photo, reply, replied_by FROM place_review LIMIT 0',
      );
    if (mode === 'demo' && process.env.FYNWAY_CITY_LISTINGS === '1') {
      const city = await db.query(
        'SELECT 1 FROM public_place WHERE id=ANY($1::uuid[]) LIMIT 1',
        [localVenues.map((v) => v.id)],
      );
      if (!city.rowCount) throw new Fault(503, 'UNAVAILABLE');
    }
  }, true);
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
if (citiesEnabled)
  guest.get('/cities', async (_req, res) => {
    res.json({ data: await atomic(counts, true), meta });
  });
if (routingEnabled) mountRouting(guest);
if (trailsEnabled)
  guest.get('/trails', async (req, res) => {
    if (Object.keys(req.query).length) throw new Fault(400, 'BAD_REQUEST');
    res.json({ data: await atomic(guestTrails, true), meta });
  });
if (waitEnabled) mountWait(guest);
if (reviewsEnabled) mountReviewFeed(guest);
if (mediaEnabled) mountPhotoReader(guest);
mountMenuQr(guest);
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
if (amenitiesEnabled)
  guest.get('/amenities', async (req, res) => {
    const selected = cityId.safeParse(req.query.cityId);
    if (citiesEnabled ? !selected.success : req.query.cityId !== undefined)
      throw new Fault(422, 'VALIDATION', [
        { path: 'cityId', code: citiesEnabled ? 'FORMAT' : 'UNKNOWN_FIELD' },
      ]);
    const stats = await atomic(async (db) => {
      const { rows } = await db.query(
        "SELECT revision_id, profile->'amenities' AS checks_data, checks FROM public_place p WHERE TRUE" +
          (await searchArea(db, '$1')),
        citiesEnabled ? [selected.data] : [],
      );
      const known = Object.fromEntries(amenityKeys.map((k) => [k, 0]));
      const now = Date.now();
      for (const row of rows) {
        const facts = publicAmenities(
          row.checks_data,
          row.revision_id,
          iso(row.checks?.profile),
          now,
        );
        for (const k of amenityKeys)
          if (facts[k] && facts[k]?.state !== 'unknown') known[k]++;
      }
      return amenityCoverage.parse({ total: rows.length, known });
    }, true);
    res.json(stats);
  });
const projection = (
  withMenu = false,
  withItems = false,
) => `SELECT p.*,${counterColumn}${placeCityColumn}${photoProjection}
 ${
   withItems
     ? `(SELECT jsonb_agg(i.item || jsonb_build_object('id',i.id,'priceMinor',i.price) ORDER BY s.position,i.position)
 FROM menu_section s JOIN menu_item i ON i.revision_id=s.revision_id AND i.section_id=s.id
 WHERE s.revision_id=p.revision_id AND p.kind='structured') AS menu_items,`
     : ''
 }
  ${
    withMenu
      ? `(SELECT jsonb_agg(title) FROM menu_section WHERE revision_id=p.revision_id) AS menu_titles,
  (SELECT jsonb_agg(item->'name') FROM menu_item WHERE revision_id=p.revision_id) AS item_names,`
      : ''
  } (SELECT jsonb_agg(i.item->'features') FROM menu_item i WHERE i.revision_id=p.revision_id AND i.item ? 'features') AS dish_features FROM public_place p`;
function project(
  r: QueryResultRow,
  withLinks = false,
  now = Date.now(),
  late = false,
) {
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
  const managed = photosFor(r.approved_photos);
  const c = r.checks ?? {};
  const amenities = amenitiesEnabled
    ? publicAmenities(r.profile.amenities, r.revision_id, iso(c.profile))
    : undefined;
  if (amenities) {
    // Keep older clients from displaying stale positive badges.
    for (const k of ['card', 'wifi', 'stepFree', 'pets'] as const) {
      const i = tags.indexOf(k);
      if (i !== -1) tags.splice(i, 1);
      if (amenities[k]?.state === 'yes') tags.push(k);
    }
  }
  return detail.parse({
    ...exposeCounter(r.counter, now),
    ...(calendarEnabled && (withLinks || late)
      ? { calendar: publicCalendar(r.profile.calendar, now, withLinks) }
      : {}),
    ...(withLinks && menuOrigin && r.kind !== 'none'
      ? { menuAccess: publishedAccess(r.id, r.profile.orderLinks) }
      : {}),
    ...(amenities ? { amenities } : {}),
    id: r.id,
    revisionId: r.revision_id,
    publishedAt: r.published_at.toISOString(),
    ...(r.cityId ? { cityId: r.cityId } : {}),
    zone: r.cityId ? cities[r.cityId as CityId].zone : 'Europe/Kyiv',
    name,
    address,
    kind,
    description,
    temporaryClosed,
    hours,
    publicPhone,
    website,
    photos: managed.length ? managed : photos,
    ...(managed.length ? { cover: managed[0] } : {}),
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
  if (
    !dishesEnabled &&
    req.body &&
    [
      'dishCategories',
      'dishQuery',
      'dishRequirements',
      'itemPriceMaxMinor',
    ].some((k) => Object.hasOwn(req.body, k))
  )
    throw new Fault(422, 'VALIDATION', [
      { path: 'body', code: 'UNKNOWN_FIELD' },
    ]);
  if (!countersEnabled && req.body && Object.hasOwn(req.body, 'stationFood'))
    throw new Fault(422, 'VALIDATION', [
      { path: 'stationFood', code: 'UNKNOWN_FIELD' },
    ]);
  if (!calendarEnabled && req.body && Object.hasOwn(req.body, 'openAt'))
    throw new Fault(422, 'VALIDATION', [
      { path: 'openAt', code: 'UNKNOWN_FIELD' },
    ]);
  if (!calendarEnabled && req.body && Object.hasOwn(req.body, 'lateOpen'))
    throw new Fault(422, 'VALIDATION', [
      { path: 'lateOpen', code: 'UNKNOWN_FIELD' },
    ]);
  if (!amenitiesEnabled && req.body && Object.hasOwn(req.body, 'amenities'))
    throw new Fault(422, 'VALIDATION', [
      { path: 'body', code: 'UNKNOWN_FIELD' },
    ]);
  const hasCity = !!req.body && Object.hasOwn(req.body, 'cityId');
  if (citiesEnabled !== hasCity)
    throw new Fault(422, 'VALIDATION', [
      { path: 'cityId', code: citiesEnabled ? 'REQUIRED' : 'UNKNOWN_FIELD' },
    ]);
  const parsed = readSearch(req.body);
  if ('error' in parsed) {
    res.status(422).json(parsed);
    return;
  }
  const s = parsed.data;
  res.json(
    await atomic(async (db, version) => {
      const area = await searchArea(db);
      const { rows } = await db.query(
        `${projection(req.query.menuChoices === '1', searchesMenu(s))} WHERE ($1::int IS NULL OR bill<=$1) AND ($2::text IS NULL OR $2=ANY(keys))${area}`,
        [
          s.averageBillMaxMinor,
          s.category,
          ...(citiesEnabled ? [s.cityId] : []),
        ],
      );
      const now = Date.now();
      const places = rows.map((row) => {
        const p = project(row, false, now, !!(s.lateOpen || s.openAt));
        if (!row.menu_items) return p;
        const menuItems = (
          row.menu_items as Parameters<typeof publicDish>[0][]
        ).map((it, i) =>
          publicDish(it, p.revisionId, i, p.checks.menuAt ?? undefined),
        );
        return { ...p, menuItems };
      });
      // F identifiers are searchable only on the synthetic records in the demo database.
      const fixture = mode === 'demo' && /^(test|тест) f[1-6]$/.test(s.q);
      const page = fixture
        ? searchPublished(
            places.filter(
              (p) =>
                p.id === '00000000-0000-4000-8000-00000000000' + s.q.slice(-1),
            ),
            { ...s, q: '' },
            mode,
            version,
            undefined,
            now,
          )
        : searchPublished(places, s, mode, version, undefined, now);
      await attachRatings(db, page.data);
      return page;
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
        if (!menu)
          return placeResponse.parse({ data: project(row, true), meta });
        const menuSections = await sections(db, row.revision_id);
        let position = 0;
        for (const section of menuSections)
          section.items = section.items.map(
            (it: Parameters<typeof publicDish>[0]) =>
              publicDish(
                it,
                row.revision_id,
                position++,
                iso(row.checks?.menu) ?? undefined,
              ),
          );
        if (mediaEnabled)
          for (const s of menuSections)
            for (const i of s.items) {
              const [photo] = photosFor(row.approved_photos, i.id);
              if (photo) i.photo = photo;
            }
        return menuResponse.parse({
          data: {
            placeId: id.data,
            revisionId: row.revision_id,
            kind: row.kind,
            photo: row.photo,
            verifiedAt: iso(row.checks?.menu),
            currency: 'UAH',
            sections: menuSections,
          },
          meta,
        });
      }, true),
    );
  });
}
