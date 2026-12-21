import qrcode from 'qrcode-generator';
import { routingEnabled } from './routing.ts';
import { trailsEnabled } from './trails.ts';
import { citiesEnabled } from './cities.ts';
import { mountIndexing } from './indexing.ts';
import { noticesEnabled } from './notices.ts';
import { loyaltyEnabled } from './loyalty.ts';
import { mode, countersEnabled } from './db.ts';
import { simulationEnabled } from './subscription.ts';
import { promotionsEnabled } from './promotion.ts';
import { activityEnabled, collecting } from './activity.ts';
import { waitEnabled } from './wait.ts';
import { mobileProfiles } from './sprint.ts';
import { mailMode, windowsGmail } from './mail/index.ts';
import { configured } from './mail/gmail.ts';
import { reviewsEnabled } from './reviews.ts';
import { calendarEnabled } from './calendar.ts';
import { mediaEnabled } from './media.ts';
import { amenitiesEnabled } from './amenities.ts';
import { dishesEnabled } from './dishes.ts';
import { mountOffline, offlineEnabled } from './pwa.ts';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Start downloading the discovery route alongside the entry module. Only
// follow static imports, never the map, place details or staff tools.
function discoveryHints(dir: string) {
  const file = join(dir, '.vite', 'manifest.json');
  if (!existsSync(file)) return '';
  const chunks: Record<
    string,
    {
      file: string;
      name?: string;
      imports?: string[];
      dynamicImports?: string[];
      css?: string[];
    }
  > = JSON.parse(readFileSync(file, 'utf8'));
  const visited = new Set<string>();
  const hints = new Set<string>();
  function visit(key: string, preload: boolean) {
    const chunk = chunks[key];
    if (!chunk || visited.has(key)) return;
    visited.add(key);
    if (preload) {
      hints.add(`<link rel="modulepreload" crossorigin href="/${chunk.file}">`);
      for (const css of chunk.css ?? [])
        hints.add(`<link rel="preload" as="style" crossorigin href="/${css}">`);
    }
    for (const dependency of chunk.imports ?? []) visit(dependency, preload);
  }
  // Vite already adds the entry's own dependencies to index.html.
  visit('index.html', false);
  // Rollup can key dynamic entries by source path or by a generated chunk ID.
  const discovery = chunks['index.html']?.dynamicImports?.find(
    (key) => chunks[key]?.name === 'App',
  );
  if (discovery) visit(discovery, true);
  return [...hints].join('');
}

export function mountSite(app: express.Express) {
  const dir = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  const entry = join(dir, 'index.html');
  if (!existsSync(entry)) throw Error('Build client first');
  if (windowsGmail)
    app.get('/mail-status.json', (_req, res) =>
      res.set('Cache-Control', 'no-store').json({ ready: configured() }),
    );
  if (mailMode && process.env.FYNWAY_GUEST_ACCOUNTS !== '0') {
    app.get(['/login', '/register'], (req, res) => {
      const action = req.path.toLowerCase().startsWith('/register')
        ? 'register'
        : 'login';
      res.set('Cache-Control', 'no-store').redirect('/saved?auth=' + action);
    });
  }
  if (mode === 'live') {
    // The separate Kyiv example must never render on public deployments.
    app.get(
      ['/catalog', '/venues/:slug', '/login', '/favorites'],
      (req, res) => {
        res
          .set('Cache-Control', 'no-store')
          .redirect(
            req.path.replace(/\/$/, '').toLowerCase() === '/favorites'
              ? '/saved'
              : '/explore?view=list',
          );
      },
    );
  }
  const discovery = discoveryHints(dir);
  const phone = process.env.FYNWAY_PHONE_ORIGIN;
  const shareOrigin =
    process.env.APP_ORIGIN === 'http://127.0.0.1:4180' &&
    process.env.PGDATABASE === 'fynway_demo_mobile' &&
    phone &&
    /^https:\/\/(?:\d{1,3}\.){3}\d{1,3}:4175$/.test(phone)
      ? phone
      : undefined;
  app.get('/app-qr.svg', (_req, res) => {
    const target = shareOrigin ?? process.env.APP_ORIGIN;
    if (!target) return res.sendStatus(404);
    const qr = qrcode(0, 'M');
    qr.addData(new URL('/', target).href, 'Byte');
    qr.make();
    res
      .type('image/svg+xml')
      .set('Cache-Control', 'no-store')
      .send(qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true }));
  });
  mountOffline(app, dir, noticesEnabled);
  const indexing = mountIndexing(app, dir);
  app.get('/favicon.ico', (_req, res) =>
    res.redirect('/fynway-pin-app-icon.svg'),
  );
  const assets = join(dir, 'assets');
  const built = new Set(readdirSync(assets));
  app.get(/^\/assets\/([\w.-]+\.(?:js|css))$/, (req, res, next) => {
    const name = req.params[0];
    if (!built.has(name)) return next();
    res.vary('Accept-Encoding');
    if (req.get('Range') || !req.get('Accept-Encoding')) return next();
    const encoding = req.acceptsEncodings('br', 'gzip', 'identity');
    if (encoding !== 'br' && encoding !== 'gzip') return next();
    const file = name + (encoding === 'br' ? '.br' : '.gz');
    if (!built.has(file)) return next();
    res.type(name.endsWith('.css') ? 'css' : 'js');
    res.set('Content-Encoding', encoding);
    res.sendFile(join(assets, file), { immutable: true, maxAge: '1y' });
  });
  app.use(
    '/assets',
    express.static(assets, {
      immutable: true,
      maxAge: '1y',
      index: false,
      redirect: false,
    }),
  );
  app.use(express.static(dir, { index: false, redirect: false, maxAge: 0 }));
  app.get(/.*/, (req, res, next) => {
    if (
      /^\/(api|assets)(\/|$)/i.test(req.path) ||
      req.path.includes('.') ||
      !req.accepts('html')
    )
      return next();
    res.set('Cache-Control', 'no-store');
    let tags = process.env.FYNWAY_SPRINT_HOST
      ? '<meta name="fynway-sprint" content="1">'
      : '';
    if (shareOrigin)
      tags += '<meta name="fynway-share" content="' + shareOrigin + '">';
    if (
      offlineEnabled &&
      /^\/(?:explore|saved|places\/[^/]+(?:\/menu)?)?$/.test(req.path)
    ) {
      tags +=
        '<link rel="manifest" href="/fynway.webmanifest"><meta name="fynway-offline" content="1">';
      if (noticesEnabled)
        tags += '<meta name="fynway-notifications" content="local">';
    }
    if (routingEnabled)
      tags += '<meta name="fynway-routing" content="local-ors">';
    if (trailsEnabled) tags += '<meta name="fynway-trails" content="local">';
    if (countersEnabled)
      tags += '<meta name="fynway-station-food" content="local">';
    if (citiesEnabled) tags += '<meta name="fynway-cities" content="local">';
    if (activityEnabled && req.path.startsWith('/owner/places/'))
      tags += '<meta name="fynway-activity" content="report">';
    if (
      collecting &&
      /^\/(?:explore|saved|places\/[^/]+(?:\/menu)?)?$/.test(req.path)
    )
      tags += '<meta name="fynway-activity" content="consent">';
    if (simulationEnabled && req.path === '/team/places')
      tags += '<meta name="fynway-subscription-simulator" content="1">';
    if (
      mode === 'demo' &&
      !process.env.FYNWAY_SPRINT_HOST &&
      process.env.FYNWAY_DISCOVERY === '1' &&
      ['/', '/explore', '/saved'].includes(req.path)
    )
      tags += '<meta name="fynway-discovery" content="1">';
    if (
      loyaltyEnabled &&
      /^\/(?:explore|saved|places\/[^/]+(?:\/menu)?|owner\/places\/[^/]+)?$/.test(
        req.path,
      )
    )
      tags += '<meta name="fynway-loyalty" content="1">';
    if (promotionsEnabled)
      tags += '<meta name="fynway-promotions" content="1">';
    if (waitEnabled) tags += '<meta name="fynway-wait" content="1">';
    if (
      mode === 'demo' &&
      (!process.env.FYNWAY_SPRINT_HOST || mobileProfiles) &&
      process.env.FYNWAY_PROFILE === '1'
    )
      tags += '<meta name="fynway-profile" content="1">';
    if (mode === 'demo' && process.env.FYNWAY_CITY_LISTINGS === '1')
      tags += '<meta name="fynway-city-listings" content="1">';
    if (windowsGmail && !configured())
      tags += '<meta name="fynway-mail-setup" content="required">';
    if (mailMode)
      tags += '<meta name="fynway-email" content="' + mailMode + '">';
    if (reviewsEnabled) tags += '<meta name="fynway-reviews" content="1">';
    if (calendarEnabled) tags += '<meta name="fynway-calendar" content="1">';
    if (mediaEnabled) tags += '<meta name="fynway-media" content="1">';
    if (amenitiesEnabled) tags += '<meta name="fynway-amenities" content="1">';
    if (dishesEnabled) tags += '<meta name="fynway-dishes" content="1">';
    const indexPage = indexing?.matches(req) && req.path.startsWith('/places/');
    if (['/', '/explore', '/saved'].includes(req.path)) tags += discovery;
    if (!tags && !indexPage) return res.sendFile(entry);
    const html = readFileSync(entry, 'utf8').replace(
      '</head>',
      tags + '</head>',
    );
    if (indexing && indexPage) return indexing.serve(req, res, html);
    res.type('html').send(html);
  });
}
export const headers: express.RequestHandler = (_req, res, next) => {
  const tiles =
    process.env.VITE_OPENFREEMAP === '1'
      ? ' https://tiles.openfreemap.org'
      : ' https://vector.openstreetmap.org';
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "worker-src 'self'",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "connect-src 'self'" + tiles,
      "img-src 'self' data: blob:" + tiles,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'X-Robots-Tag': 'noindex',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  });
  next();
};
