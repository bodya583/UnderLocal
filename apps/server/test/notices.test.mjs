import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('notification click checks current public visibility and ignores foreign destinations', async () => {
  const source = readFileSync(
    new URL('../notice-worker.js', import.meta.url),
    'utf8',
  );
  const id = '10000000-0000-4000-8000-000000000013';
  const opened = [],
    requests = [];
  let click,
    visible = true;
  runInNewContext(source, {
    AbortSignal,
    self: {
      addEventListener(type, handler) {
        if (type === 'notificationclick') click = handler;
      },
      clients: {
        openWindow(url) {
          opened.push(url);
        },
      },
    },
    fetch: async (url, options) => {
      requests.push([url, options.credentials, options.redirect]);
      return { ok: visible, json: async () => ({ data: { id } }) };
    },
  });
  async function visit(value) {
    let job;
    click({
      notification: {
        tag: 'fynway-catalogue',
        data: { id: value, url: 'https://example.invalid' },
        close() {},
      },
      waitUntil(task) {
        job = task;
      },
    });
    await job;
  }
  await visit(id);
  visible = false;
  await visit(id);
  await visit('//example.invalid');
  assert.deepEqual(opened, ['/places/' + id, '/explore', '/explore']);
  const expected = ['/api/places/' + id, 'omit', 'error'];
  assert.deepEqual(requests, [expected, expected]);
});
