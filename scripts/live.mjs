// Explicit entry point for the single-host release. Never inherit a demo target.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const action = process.argv[2];
const env = process.env;
const preview = action === 'preview';
const checks = action === 'check';
const issue = (reason) => {
  throw Object.assign(new Error(reason), { name: 'LiveCheck' });
};
let message = 'Перевірте збірку й параметри live.';
let pool;
try {
  if (
    !['check', 'preview', 'start'].includes(action) ||
    process.argv.length !== 3
  )
    issue('Невідома команда.');
  if (
    env.FYNWAY_MODE !== 'live' ||
    env.FYNWAY_SPRINT_HOST ||
    env.PGHOST !== '127.0.0.1' ||
    env.PGUSER !== 'fynway_app' ||
    !/^fynway_live(?:_[a-z0-9_]+)?$/.test(env.PGDATABASE ?? '') ||
    !/^\d{1,5}$/.test(env.PGPORT ?? '') ||
    +env.PGPORT < 1 ||
    +env.PGPORT > 65535 ||
    (!env.PGPASSFILE && !env.PGPASSWORD)
  )
    issue(
      'Потрібні окрема локальна БД fynway_live, роль fynway_app і режим live без Sprint.',
    );
  const port = env.SITE_PORT ?? '4173';
  if (!/^[1-9]\d{0,4}$/.test(port) || +port > 65535)
    issue('Перевірте SITE_PORT.');
  for (const path of [
    '../apps/client/dist/index.html',
    '../apps/client/dist/.vite/manifest.json',
    '../apps/server/dist/index.js',
  ]) {
    if (!existsSync(fileURLToPath(new URL(path, import.meta.url))))
      issue('Спочатку виконайте pnpm build.');
  }
  // Missing lazy chunks can break the map or the editor long after startup.
  message =
    'Збірка клієнта неповна. Виконайте pnpm build і перенесіть весь каталог dist.';
  const client = new URL('../apps/client/dist/', import.meta.url);
  const manifest = JSON.parse(
    readFileSync(new URL('.vite/manifest.json', client), 'utf8'),
  );
  if (
    !manifest['index.html']?.isEntry ||
    !manifest['src/prototype/zhytomyr.bin']?.file
  )
    issue(message);
  for (const chunk of Object.values(manifest)) {
    for (const filename of [
      chunk.file,
      ...(chunk.css ?? []),
      ...(chunk.assets ?? []),
    ]) {
      const file = statSync(new URL(filename, client));
      if (!file.isFile() || !file.size) issue(message);
    }
  }
  message = 'Перевірте збірку сервера й параметри live.';
  const { pool: appPool, atomic } = await import('../apps/server/dist/db.js');
  pool = appPool;
  const local = 'http://127.0.0.1:' + port;
  if (preview) env.APP_ORIGIN = local;
  const { publicOrigin } = await import('../apps/server/dist/menuLinks.js');
  const { cities, pilot } =
    await import('../packages/contracts/dist/fynway.js');
  const validOrigin = publicOrigin(env.APP_ORIGIN, env.APP_ORIGIN, false);
  const b = cities[pilot].bounds;
  message = 'Перевірте доступ ролі, міграції та режим бази. Дані не змінено.';
  const report = await atomic(async (db) => {
    const {
      rows: [r],
    } = await db.query(
      `
     SELECT current_database() AS target, current_user AS actor,
       (SELECT count(*)::int FROM place WHERE published IS NULL AND NOT ever) AS drafts,
       (SELECT count(*)::int FROM public_place) AS published,
       EXISTS(SELECT FROM team_user WHERE active) AS has_editor,
       EXISTS(SELECT FROM evidence WHERE kind='synthetic') AS samples,
       EXISTS(SELECT FROM public_place p WHERE
         p.lat IS NULL OR p.lat<$1 OR p.lat>=$2 OR p.lng IS NULL OR p.lng<$3 OR p.lng>=$4
         OR p.published_at>now() OR cardinality(p.keys)=0
         OR nullif(btrim(p.profile->'name'->>'original'),'') IS NULL
         OR nullif(btrim(p.profile->'address'->>'original'),'') IS NULL
         OR EXISTS (
            SELECT FROM (VALUES ('profile',true), ('bill',p.bill IS NOT NULL),
            ('menu',p.kind<>'none'),('hours',EXISTS(
                SELECT FROM jsonb_array_elements(p.profile->'hours') AS h WHERE h->>'state'<>'unknown'
            ))) AS scopes(scope,needed)
            WHERE needed AND NOT EXISTS (
              SELECT FROM evidence e WHERE e.scope=scopes.scope AND e.revision_id=p.revision_id
              AND e.checked_at<=now() AND length(trim(e.reference))>0 AND e.kind<>'synthetic'
            ))) AS incomplete,
       to_regclass('food_trail') IS NOT NULL AS last_schema
   `,
      [b.south, b.north, b.west, b.east],
    );
    return r;
  }, true);
  if (
    report.target !== env.PGDATABASE ||
    report.actor !== 'fynway_app' ||
    !report.last_schema
  )
    issue('Перевірте робочу роль, назву бази й наявність схеми 015.');
  if (report.samples || report.incomplete)
    issue(
      'Є синтетичні джерела або публічні записи без обов’язкових даних. Перевірте каталог.',
    );
  console.log(
    'Live · чернеток',
    report.drafts,
    '· опубліковано',
    report.published,
  );
  const pending = [];
  if (!report.has_editor) pending.push('створіть обліковий запис команди');
  if (!report.published) pending.push('перевірте й опублікуйте перший заклад');
  if (!validOrigin)
    pending.push('налаштуйте APP_ORIGIN для власного HTTPS-домену');
  if (pending.length && !preview)
    issue('До публічного запуску — ' + pending.join(', ') + '.');
  if (preview)
    console.log('Локальний перегляд. Публічний доступ не перевіряється.');
  if (checks) {
    await pool.end();
    console.log(
      'Локальна перевірка пройдена. HTTPS і доступність ззовні перевіряються окремо.',
    );
  } else {
    message = 'Не вдалося запустити сервер. Перевірте збірку й порт.';
    await import('./serve.mjs');
  }
} catch (error) {
  if (pool) await pool.end().catch(() => {});
  console.error(
    error instanceof Error && error.name === 'LiveCheck'
      ? error.message
      : message,
  );
  process.exitCode = 1;
}
