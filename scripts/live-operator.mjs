// Only the two explicit owner operations, never seed or showcase.
const {
  PGHOST,
  PGDATABASE,
  PGUSER,
  PGPORT,
  PGPASSFILE,
  PGPASSWORD,
  FYNWAY_MODE,
  FYNWAY_SPRINT_HOST,
} = process.env;
const [action, ...args] = process.argv.slice(2);
if (
  PGHOST !== '127.0.0.1' ||
  FYNWAY_MODE !== 'live' ||
  PGUSER !== 'fynway_owner' ||
  !/^\d{1,5}$/.test(PGPORT ?? '') ||
  +PGPORT < 1 ||
  +PGPORT > 65535 ||
  (!PGPASSFILE && !PGPASSWORD) ||
  !/^fynway_live(?:_[a-z0-9_]+)?$/.test(PGDATABASE ?? '') ||
  FYNWAY_SPRINT_HOST
) {
  throw new Error('Потрібні окрема локальна база live та її власник.');
}
if (action === 'migrate' && !args.length) {
  await import('../apps/server/dist/operator.js');
} else if (
  action === 'team' &&
  args.length === 2 &&
  ['create', 'disable', 'reset'].includes(args[0])
) {
  process.argv.splice(2, 1);
  await import('../apps/server/dist/account.js');
} else
  throw new Error(
    'Use pnpm live:migrate or pnpm live:team create|reset|disable LOGIN',
  );
