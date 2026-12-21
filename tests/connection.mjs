import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const env = { ...process.env, PORT: '43762', FYNWAY_MODE: 'demo' };
const browser = await chromium.launch({
  channel: process.env.CHANNEL ?? 'chrome',
});
const page = await browser.newPage();
const web = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--port', '43617'],
  { env, cwd: 'apps/client' },
);
let server;
async function start() {
  server = spawn(process.execPath, ['apps/server/dist/index.js'], { env });
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
}
try {
  await start();
  const url = 'http://127.0.0.1:43617';
  // Vite can log a dependency refresh before the UI is reachable.
  const timeout = AbortSignal.timeout(10000);
  while (web.exitCode === null) {
    timeout.throwIfAborted();
    const response = await fetch(url, {
      method: 'HEAD',
      signal: timeout,
    }).catch(() => null);
    if (response?.ok) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await page.goto(url + '/diagnostics');
  await page
    .getByText('API доступний', { exact: false })
    .waitFor({ timeout: 6000 });
  const r = await page.request.get(url + '/api/health');
  assert.equal(r.status(), 200);
  assert.match(r.headers()['content-type'], /^application\/json/);
  assert.deepEqual(await r.json(), { data: { status: 'ok', mode: 'demo' } });
  await page.click('.preferences-button');
  await page.click('.preferences-dialog .switch [lang=en]');
  await page.keyboard.press('Escape');
  server.kill();
  await once(server, 'exit');
  await page.getByText('Retry').click();
  await page.getByText('API unavailable').waitFor({ timeout: 7000 });
  await start();
  await page.getByText('Retry').click();
  await page
    .getByText('API available · Sample data')
    .waitFor({ timeout: 6000 });
  console.log('Health proxy, stopped API and restart verified');
} finally {
  server?.kill();
  web.kill();
  await browser.close();
}
