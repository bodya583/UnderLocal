process.env.NODE_ENV = 'production';
if (process.env.RENDER === 'true') {
  process.env.PORT ??= '10000';
  const origin = process.env.RENDER_EXTERNAL_URL || process.env.APP_ORIGIN;
  if (!origin || new URL(origin).protocol !== 'https:')
    throw Error('Render requires an HTTPS origin');
  process.env.APP_ORIGIN = new URL(origin).origin;
} else {
  process.env.PORT = process.env.SITE_PORT ?? '4173';
  process.env.APP_ORIGIN ??= 'http://127.0.0.1:' + process.env.PORT;
}
process.env.SERVE_CLIENT = '1';
await import('../apps/server/dist/index.js');
