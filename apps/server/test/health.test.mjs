import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('GET /api/health exposes only liveness and configured mode', async (t) => {
  const child = spawn(process.execPath, ['dist/index.js'], {
    env: { ...process.env, PORT: '43761', FYNWAY_MODE: 'demo' },
  });
  t.after(() => child.kill());
  await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  const call = (path, options) =>
    fetch('http://127.0.0.1:43761' + path, options);
  const r = await call('/api/health');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await r.json(), { data: { status: 'ok', mode: 'demo' } });
  assert.deepEqual(await (await call('/health')).json(), { status: 'ok' });
  const missing = await call('/api/no-route');
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, 'NOT_FOUND');
  const tooLarge = await call('/api/health', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ test: 'x'.repeat(17000) }),
  });
  assert.equal(tooLarge.status, 413);
});
