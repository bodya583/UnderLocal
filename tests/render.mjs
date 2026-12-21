import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';

for (const render of [false, true]) {
  test(render ? 'Render uses PORT' : 'local uses SITE_PORT', async () => {
    const port = render ? 43957 : 43956;
    const child = spawn(process.execPath, ['scripts/serve.mjs'], {
      windowsHide: true,
      env: {
        SystemRoot: process.env.SystemRoot,
        RENDER: String(render),
        RENDER_EXTERNAL_URL: 'https://example.onrender.com',
        SITE_PORT: '43956',
        PORT: '43957',
      },
    });
    try {
      const [line] = await once(child.stdout, 'data', {
        signal: AbortSignal.timeout(8000),
      });
      const host = render ? '0.0.0.0' : '127.0.0.1';
      assert.equal(String(line).trim(), `API http://${host}:${port}`);
      const base = 'http://127.0.0.1:' + port;
      assert.deepEqual(await (await fetch(base + '/health')).json(), {
        status: 'ok',
      });
      const page = await fetch(base + '/');
      assert.equal(page.status, 200);
      assert.match(page.headers.get('content-type'), /text\/html/);
    } finally {
      if (child.exitCode === null) {
        const stopped = once(child, 'exit');
        child.kill();
        await stopped;
      }
    }
  });
}
