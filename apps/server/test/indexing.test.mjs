import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { indexOrigin } from '../dist/indexing.js';
import { renderPage, sitemap } from '../dist/indexPage.js';

const origin = 'https://local.index.test';
const shell =
  '<html lang="uk"><head><title>Fynway</title></head><body></body></html>';
const record = {
  id: '10000000-0000-4000-8000-000000000013',
  revision: '30000000-0000-4000-8000-000000000013',
  published: new Date('2026-12-19T09:15:00Z'),
  menu: true,
  name: {
    original: 'Кава & "</title><script> $&',
    lang: 'uk',
    translation: null,
  },
  address: {
    original: 'Тестова вулиця',
    translation: 'Test Street',
    lang: 'uk',
  },
};

test('a demo, unapproved asset or untrusted origin cannot activate public indexing', () => {
  const logo = Buffer.from('isolated test');
  const config = {
    FYNWAY_MODE: 'live',
    FYNWAY_INDEXING: '1',
    FYNWAY_INDEX_IMAGE_SHA256: createHash('sha256').update(logo).digest('hex'),
    APP_ORIGIN: 'https://index.unitmock',
    FYNWAY_INDEX_ORIGIN: 'https://index.unitmock',
  };
  assert.equal(indexOrigin(config, logo), config.APP_ORIGIN);
  for (const change of [
    { FYNWAY_MODE: 'demo' },
    { FYNWAY_SPRINT_HOST: 'localhost' },
    { FYNWAY_INDEXING: '0' },
    { APP_ORIGIN: 'https://other.unitmock' },
    { FYNWAY_INDEX_IMAGE_SHA256: undefined },
    { APP_ORIGIN: origin, FYNWAY_INDEX_ORIGIN: origin },
  ]) {
    assert.equal(indexOrigin({ ...config, ...change }, logo), undefined);
  }
  assert.equal(indexOrigin(config, Buffer.from('changed')), undefined);
});

test('published HTML escapes business text, localizes labels and lists only available menu routes', () => {
  const menu = renderPage(shell, origin, 'en', true, record);
  assert.equal(menu.status, 200);
  assert.match(
    menu.html,
    /Menu · Кава &amp; &quot;&lt;\/title&gt;&lt;script&gt; \$&amp;/,
  );
  assert.match(menu.html, /Test Street/);
  assert.ok(
    menu.html.includes(
      'rel="canonical" href="' + origin + '/places/' + record.id + '/menu"',
    ),
  );
  assert.doesNotMatch(menu.html, /<script>|hreflang|rating/i);
  const none = { ...record, menu: false };
  assert.match(
    renderPage(shell, origin, 'uk', false, none).html,
    /Тестова вулиця/,
  );
  for (const item of [undefined, none]) {
    const missing = renderPage(shell, origin, 'uk', true, item);
    assert.equal(missing.status, 404);
    assert.match(missing.html, /href="\/explore"/);
    assert.doesNotMatch(missing.html, /canonical|og:|Кава/);
  }
  assert.equal(
    renderPage(shell, origin, 'uk', true, undefined, true).status,
    503,
  );
  const xml = sitemap(origin, [none]);
  assert.ok(xml.includes('<loc>' + origin + '/places/' + record.id + '</loc>'));
  assert.doesNotMatch(xml, /\/menu|Кава|<script>/);
  assert.ok(sitemap(origin, [record]).includes(record.id + '/menu</loc>'));
});
