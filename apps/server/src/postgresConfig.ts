export function postgresConfig(
  source: string | undefined,
  role: 'app' | 'owner',
) {
  let url: URL;
  try {
    url = new URL(source ?? '');
  } catch {
    throw Error('Missing or invalid PostgreSQL URL');
  }
  const user = decodeURIComponent(url.username),
    password = decodeURIComponent(url.password),
    database = decodeURIComponent(url.pathname.slice(1));
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !password ||
    !user ||
    !database ||
    (role === 'app') !== (user === 'fynway_app')
  )
    throw Error('Invalid PostgreSQL role or target');
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user,
    password,
    database,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
  };
}
