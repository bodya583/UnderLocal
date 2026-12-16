import { mountOffline, offlineEnabled } from './pwa.ts';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function mountSite(app: express.Express) {
  const dir = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  const entry = join(dir, 'index.html');
  if (!existsSync(entry)) throw Error('Build client first');
  mountOffline(app, dir);
  app.get('/favicon.ico', (_req, res) =>
    res.redirect('/fynway-pin-app-icon.svg'),
  );
  app.use(
    '/assets',
    express.static(join(dir, 'assets'), {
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
    if (
      offlineEnabled &&
      /^\/(?:explore|saved|places\/[^/]+(?:\/menu)?)?$/.test(req.path)
    )
      tags +=
        '<link rel="manifest" href="/fynway.webmanifest"><meta name="fynway-offline" content="1">';
    if (tags)
      res
        .type('html')
        .send(readFileSync(entry, 'utf8').replace('<head>', '<head>' + tags));
    else res.sendFile(entry);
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
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  });
  next();
};
