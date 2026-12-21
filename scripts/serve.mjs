process.env.NODE_ENV = 'production';
if (process.env.RENDER === 'true') {
  process.env.PORT ??= '10000';
  if (
    process.env.FYNWAY_SPRINT_HOST ||
    process.env.FYNWAY_LOCAL_MAIL === '1' ||
    process.env.FYNWAY_WINDOWS_GMAIL === '1'
  )
    throw Error('Local preview settings are unavailable on Render');
  if (Boolean(process.env.MAIL_FROM) !== Boolean(process.env.RESEND_API_KEY))
    throw Error('Configure both mail variables');
  if (
    process.env.FYNWAY_REQUIRE_EMAIL === '1' &&
    (!process.env.MAIL_FROM ||
      !process.env.RESEND_API_KEY ||
      process.env.FYNWAY_GUEST_ACCOUNTS === '0' ||
      process.env.FYNWAY_MODE === 'live')
  )
    throw Error('Email registration is required but not configured');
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
