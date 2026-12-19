import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';

// Called only after access.mjs has created a fresh, isolated catalogue.
export async function offlineFlow(env, sql, fixtureId) {
  assert.match(env.PGDATABASE, /^fynway_demo_test_\d+$/);
  const base = 'http://127.0.0.1:43954',
    key = 'fynway.offline.v1';
  const browser = await chromium.launch({ channel: 'chrome' });
  let child;
  const start = async (flag) => {
    child = spawn(process.execPath, ['apps/server/dist/index.js'], {
      windowsHide: true,
      env: {
        ...env,
        PORT: '43954',
        APP_ORIGIN: base,
        FYNWAY_PWA: flag,
        SERVE_CLIENT: '1',
      },
    });
    await once(child.stdout, 'data', { signal: AbortSignal.timeout(6000) });
  };
  const ids = [fixtureId(2), fixtureId(3)];
  const url = base + '/api/offline/places/';
  const errors = [];
  try {
    const c = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    const p = await c.newPage();
    p.setDefaultTimeout(7000);
    p.on('pageerror', (e) => errors.push(e.message));
    async function shot(name) {
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (process.env.P16_SHOTS) {
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({
          path: join(process.env.P16_SHOTS, name + '.png'),
        });
      }
    }
    const read = () =>
      p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '[]'), key);
    // Exercise a real worker replacement without mutating the build.
    const previous = createServer((req, res) => {
      if (req.url === '/fynway-sw.js') {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(
          "self.addEventListener('install',e=>e.waitUntil(caches.open('fynway-shell-old')));self.addEventListener('fetch',e=>e.respondWith(fetch(e.request)))",
        );
      } else res.end('<title>Previous version</title>');
    }).listen(43954, '127.0.0.1');
    await once(previous, 'listening');
    try {
      await p.goto(base);
      await p.evaluate(async () => {
        await caches.open('unrelated');
        await navigator.serviceWorker.register('/fynway-sw.js');
        await navigator.serviceWorker.ready;
      });
    } finally {
      previous.close();
      await once(previous, 'close');
    }
    await start('1');
    for (const id of ids) {
      const res = await fetch(url + id);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const { data } = await res.json();
      assert.deepEqual(Object.keys(data).sort(), [
        'address',
        'averageBillMinor',
        'expiresAt',
        'fetchedAt',
        'id',
        'name',
      ]);
    }
    assert.equal((await fetch(url + 'bad')).status, 400);
    assert.equal((await fetch(url + fixtureId(5))).status, 404);
    // A published revision edited during the owner flow is outside the allowlist.
    assert.equal((await fetch(url + fixtureId(1))).status, 404);
    const manifest = await (await fetch(base + '/fynway.webmanifest')).json();
    assert.equal(manifest.display, 'standalone');
    for (const icon of manifest.icons) {
      const png = Buffer.from(
        await (await fetch(base + icon.src)).arrayBuffer(),
      );
      assert.equal(
        png.readUInt32BE(16) + 'x' + png.readUInt32BE(20),
        icon.sizes,
      );
    }
    let mapLoads = 0;
    p.on('request', (req) => {
      if (req.url().includes('maplibre-gl-worker')) mapLoads++;
    });
    await p.goto(base + '/saved');
    await p.waitForFunction(
      async () =>
        !(await caches.has('fynway-shell-old')) &&
        navigator.serviceWorker.controller?.state === 'activated' &&
        !!(await caches.match('/offline.html')),
    );
    assert.equal(await p.locator('link[rel=manifest]').count(), 1);
    assert.deepEqual(await read(), []);
    const checkWorker = await p.reload();
    assert.equal(checkWorker.fromServiceWorker(), true);
    await p.waitForSelector('.saved-empty');
    // Simulate a phone that still reports Wi-Fi but cannot reach the server.
    await p.addInitScript(() => {
      if (location.pathname === '/') {
        Object.defineProperty(navigator, 'onLine', { value: true });
        window.addEventListener('online', (e) => e.stopImmediatePropagation());
      }
    });
    await c.setOffline(true);
    await p.goto(base + '/');
    await p.waitForSelector('.pocket');
    assert.equal(await p.locator('.pocket li').count(), 0);
    await p.locator('.pocket-retry').press('Enter');
    await p.waitForSelector('.pocket [role=status]:not(:empty)');
    await shot('empty');
    await p.evaluate(
      (ids) =>
        localStorage.setItem('fynway.favourites.v1', JSON.stringify(ids)),
      ids,
    );
    await c.setOffline(false);
    const save = p.locator('.copy-tools button').first();
    await save.waitFor();
    assert.deepEqual(await read(), []);
    await p.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === 'fynway.offline.v1')
          throw new DOMException('Full', 'QuotaExceededError');
        set.call(this, k, v);
      };
    });
    await save.press('Enter');
    await p.getByText(/Звільніть місце/).waitFor();
    assert.deepEqual(await read(), []);
    await p.reload();
    await save.tap();
    await p.waitForFunction(
      (k) => JSON.parse(localStorage.getItem(k) ?? '[]').length === 2,
      key,
    );
    await p.waitForSelector('.saved-place');
    await shot('save');
    assert.equal(mapLoads, 0);
    await p.locator('.copy-tools .erase').click();
    assert.deepEqual(await read(), []);
    assert.equal(await p.locator('.saved-place').count(), 2);
    await save.press('Enter');
    await p.waitForSelector('.copy-tools .erase');
    await p.locator('.saved-list [data-save]').first().click();
    await p.waitForFunction(
      (k) => JSON.parse(localStorage.getItem(k) ?? '[]').length === 1,
      key,
    );
    await p.evaluate(
      (ids) =>
        localStorage.setItem('fynway.favourites.v1', JSON.stringify(ids)),
      ids,
    );
    await p.reload();
    await save.tap();
    await p.waitForFunction(
      (k) => JSON.parse(localStorage.getItem(k) ?? '[]').length === 2,
      key,
    );
    await c.setOffline(true);
    await p.waitForSelector('.pocket li');
    for (const view of ['list', 'map']) {
      const response = await p.goto(
        base + '/explore?view=' + view + '&category=coffee',
      );
      assert(response?.fromServiceWorker());
      await p.waitForSelector('.pocket li');
    }
    await p.goto(base + '/saved');
    await p.waitForSelector('.pocket li');
    assert.equal(await p.locator('.pocket li time').count(), 2);
    assert.doesNotMatch(
      await p.innerText('body'),
      /Відчинено|Зачинено|Open now/,
    );
    await shot('saved-uk');
    await p.evaluate(() => {
      localStorage.setItem('fynway.locale.v1', 'en');
      localStorage.setItem(
        'fynway.layers.v1',
        JSON.stringify({ theme: 'night' }),
      );
    });
    await p.setViewportSize({ width: 320, height: 720 });
    await p.reload();
    await p.waitForSelector('html[lang=en][data-night] .pocket li');
    await shot('saved-en');
    await p.evaluate((k) => {
      const list = JSON.parse(localStorage.getItem(k));
      const now = Date.now();
      list[0].fetchedAt = new Date(now - 90000000).toISOString();
      list[0].expiresAt = new Date(now - 3600000).toISOString();
      localStorage.setItem(k, JSON.stringify(list));
    }, key);
    await p.reload();
    await p.waitForSelector('.pocket li');
    assert.equal((await read()).length, 1);
    sql(
      "UPDATE place SET published=null,published_at=null WHERE id='" +
        ids[1] +
        "'",
    );
    await p.setViewportSize({ width: 1280, height: 800 });
    await c.setOffline(false);
    await p.waitForSelector('.saved-problem');
    await p.waitForFunction((k) => !localStorage.getItem(k), key);
    assert.deepEqual(await read(), []);
    await save.press('Enter');
    await p.waitForSelector('.copy-tools .erase');
    assert.equal((await read()).length, 1);
    await shot('desktop');
    await p.goto(base + '/team/login');
    await p.waitForSelector('.signin');
    assert.equal(await p.locator('link[rel=manifest]').count(), 0);
    const cache = await p.evaluate(async () => {
      const keys = await caches.keys();
      const worker = keys.filter((k) => k.startsWith('fynway-shell-'));
      if (worker.length !== 1) throw Error('Unexpected version count');
      return (await (await caches.open(worker[0])).keys()).map((r) => r.url);
    });
    assert(cache.includes(base + '/offline.html'));
    for (const asset of cache) {
      assert.equal(new URL(asset).origin, base);
      assert.match(
        new URL(asset).pathname,
        /^\/(offline\.html|fynway-pin-(app-icon\.svg|touch\.png)|assets\/[\w.-]+\.(js|css|woff2))$/,
      );
      assert.doesNotMatch(asset, /maplibre|team|owner|guest|tiles|\/api\//i);
    }
    console.log(
      'P16 public shell',
      cache.length,
      'files. Upgrade, quota, removal, offline visit, expiry, reconnect passed.',
    );
    child.kill();
    await once(child, 'exit');
    await start('0');
    assert.equal((await fetch(url + ids[0])).status, 404);
    await p.goto(base + '/saved');
    await p.waitForSelector('.saved-place');
    await p.waitForFunction(
      async () =>
        !(await navigator.serviceWorker.getRegistration('/')) &&
        (await caches.keys()).join() === 'unrelated',
    );
    assert.deepEqual(await read(), []);
    assert.equal(await p.locator('.copy-tools, link[rel=manifest]').count(), 0);
    await p.goto(base + '/team/login');
    await p.waitForSelector('.signin');
    assert.deepEqual(errors, []);
    console.log('P16 off, guest and team routes, worker retirement passed.');
  } finally {
    child?.kill();
    await browser.close();
  }
}
