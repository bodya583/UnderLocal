import type { Express } from 'express';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const offlineEnabled =
  process.env.FYNWAY_PWA === '1' &&
  process.env.SERVE_CLIENT === '1' &&
  (process.env.FYNWAY_MODE ?? 'demo') === 'demo' &&
  (!process.env.FYNWAY_SPRINT_HOST || process.env.PORT === '4175');

function buildShell(dir: string, notices: boolean) {
  const read = (file: string) => readFileSync(join(dir, file), 'utf8');
  const html = read('offline.html');
  const shell = new Set([
    '/offline.html',
    '/fynway-pin-app-icon.svg',
    '/fynway-pin-touch.png',
  ]);
  for (const [, asset] of html.matchAll(
    /(?:src|href)="(\/assets\/[\w.-]+\.(?:js|css))"/g,
  )) {
    shell.add(asset);
    if (asset.endsWith('.css')) {
      for (const [font] of read(asset).matchAll(
        /\/assets\/(?:golos-text|manrope)-(?:cyrillic|latin)-wght-[\w.-]+\.woff2/g,
      ))
        shell.add(font);
    }
  }
  if (![...shell].some((file) => file.endsWith('.js')))
    throw Error('Missing offline entry');
  const worker =
    readFileSync(new URL('../worker.js', import.meta.url), 'utf8') +
    (notices
      ? '\n' +
        readFileSync(new URL('../notice-worker.js', import.meta.url), 'utf8')
      : '');
  const hash = createHash('sha256').update(worker);
  for (const file of shell) hash.update(readFileSync(join(dir, file)));
  return (
    'const shell=' +
    JSON.stringify([...shell]) +
    ', version="fynway-shell-' +
    hash.digest('hex').slice(0, 16) +
    '";\n' +
    worker
  );
}

export function mountOffline(app: Express, dir: string, notices = false) {
  // Keep a cleanup worker at the old URL when the experiment is disabled.
  const worker = offlineEnabled
    ? buildShell(dir, notices)
    : readFileSync(new URL('../retire.js', import.meta.url), 'utf8');
  app.get('/fynway-sw.js', (_req, res) => {
    res.set('Cache-Control', 'no-store').type('js').send(worker);
  });
  if (!offlineEnabled) {
    app.get('/offline.html', (_req, res) => {
      res.sendStatus(404);
    });
    return;
  }
  app.get('/fynway.webmanifest', (_req, res) => {
    res
      .set('Cache-Control', 'no-store')
      .type('application/manifest+json')
      .send(
        JSON.stringify({
          id: '/',
          name: 'Fynway',
          short_name: 'Fynway',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          theme_color: '#0a3cff',
          background_color: '#0a3cff',
          icons: [192, 512].map((size) => ({
            src: '/fynway-' + size + '.png',
            sizes: size + 'x' + size,
            type: 'image/png',
          })),
        }),
      );
  });
}
