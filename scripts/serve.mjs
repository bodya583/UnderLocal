process.env.NODE_ENV = 'production';
process.env.PORT = process.env.SITE_PORT ?? '4173';
process.env.APP_ORIGIN ??= 'http://127.0.0.1:' + process.env.PORT;
process.env.SERVE_CLIENT = '1';
await import('../apps/server/dist/index.js');
