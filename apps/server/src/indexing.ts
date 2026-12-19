import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Express, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { uuid } from '@underlocal/contracts/fynway';
import { atomic, mode } from './db.ts';
import { publicOrigin } from './menuLinks.ts';
import { renderPage, sitemap, type Page, type Listing } from './indexPage.ts';

export function indexOrigin(env: NodeJS.ProcessEnv, logo: Buffer) {
  if (
    env.FYNWAY_MODE !== 'live' ||
    env.FYNWAY_INDEXING !== '1' ||
    env.FYNWAY_SPRINT_HOST ||
    env.FYNWAY_INDEX_IMAGE_SHA256?.toLowerCase() !==
      createHash('sha256').update(logo).digest('hex')
  )
    return;
  return publicOrigin(env.FYNWAY_INDEX_ORIGIN, env.APP_ORIGIN, false);
}

// The view joins only the published revision. Read evidence solely as a
// predicate, never return source references, filters, coordinates or sessions.
const columns = `p.id,p.revision_id AS revision,p.published_at AS published,
  (p.kind='structured' AND EXISTS (
    SELECT FROM evidence m WHERE m.revision_id=p.revision_id AND m.scope='menu'
      AND m.checked_at<=now()
  ) AND EXISTS (SELECT FROM menu_item i WHERE i.revision_id=p.revision_id)) AS menu`;
const eligible = `FROM public_place p
 JOIN evidence e ON e.revision_id=p.revision_id AND e.scope='profile'
 WHERE p.published_at<=now() AND e.checked_at<=now()
 AND NOT EXISTS(SELECT FROM evidence s WHERE s.revision_id=p.revision_id AND s.kind='synthetic')`;

async function current(id: string) {
  return atomic(
    async (db) =>
      (
        await db.query<Page>(
          `SELECT ${columns},p.profile->'name' AS name,p.profile->'address' AS address
     ${eligible} AND p.id=$1`,
          [id],
        )
      ).rows[0],
    true,
  );
}

async function listings() {
  return atomic(
    async (db) =>
      (
        await db.query<Listing>(
          `SELECT ${columns} ${eligible} ORDER BY p.id LIMIT 50001`,
        )
      ).rows,
    true,
  );
}

function retry(res: Response) {
  res.set('Retry-After', '60').status(503).end();
}

function approved(dir: string) {
  if (mode !== 'live' || process.env.FYNWAY_INDEXING !== '1') return;
  try {
    const logo = readFileSync(join(dir, 'fynway-512.png'));
    const origin = indexOrigin(process.env, logo);
    if (origin) return { logo, origin };
  } catch {
    /* An unavailable image must not break the catalogue. */
  }
  console.warn('Indexing disabled. Check approved origin and preview image.');
}

export function mountIndexing(app: Express, dir: string) {
  const config = approved(dir);
  if (!config) return;
  const { origin, logo } = config;
  const host = new URL(origin).host;
  const matches = (req: Request) => req.get('host')?.toLowerCase() === host;
  const throttle = rateLimit({
    windowMs: 60000,
    limit: 240,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).end(),
  });
  app.get('/robots.txt', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!matches(req)) return res.status(404).end();
    // Crawlers need to fetch non-public page shells to see noindex.
    res
      .type('text/plain')
      .send('User-agent: *\nDisallow:\nSitemap: ' + origin + '/sitemap.xml\n');
  });
  app.get('/sitemap.xml', throttle, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!matches(req)) return res.status(404).end();
    try {
      const rows = await listings();
      if (!rows.length) return res.status(404).end();
      const xml = sitemap(origin, rows);
      res.removeHeader('X-Robots-Tag');
      res.type('application/xml').send(xml);
    } catch {
      retry(res);
    }
  });
  app.get(
    /^\/share\/([^/]+)\/([0-9a-f-]{36})(-menu)?\.png$/,
    throttle,
    async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const id = uuid.safeParse(req.params[0]);
      if (!matches(req) || !id.success) return res.status(404).end();
      try {
        const page = await current(id.data);
        if (
          !page ||
          page.revision !== req.params[1] ||
          (req.params[2] && !page.menu)
        )
          return res.status(404).end();
        res.type('png').send(logo);
      } catch {
        retry(res);
      }
    },
  );
  app.get(/^\/places\//, throttle);
  return {
    matches,
    serve: async (req: Request, res: Response, shell: string) => {
      const lang = req.acceptsLanguages('uk', 'en') === 'en' ? 'en' : 'uk';
      res.vary('Accept-Language');
      res.set('Content-Language', lang);
      const route = /^\/places\/([^/]+)(\/menu)?$/.exec(req.path);
      const id = uuid.safeParse(route?.[1]);
      const menu = !!route?.[2];
      try {
        const data = id.success ? await current(id.data) : undefined;
        const page = renderPage(shell, origin, lang, menu, data);
        if (page.status === 200 && !req.url.includes('?'))
          res.removeHeader('X-Robots-Tag');
        res.status(page.status).type('html').send(page.html);
      } catch {
        const page = renderPage(shell, origin, lang, menu, undefined, true);
        res.set('Retry-After', '60').status(503).type('html').send(page.html);
      }
    },
  };
}
