// Disposable loopback database only. No credentials are written to disk.
import { execFileSync, spawn } from 'node:child_process';
import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { hash } from 'argon2';
import { fixtureId } from '@underlocal/contracts/demo';
const db = 'fynway_demo_test_' + Date.now();
const name = 'fynway-demo-pg17';
const sql = (q) =>
  execFileSync(
    'docker',
    [
      'exec',
      '-i',
      name,
      'psql',
      '-XAt',
      '-U',
      'postgres',
      '-d',
      db,
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input: q, windowsHide: true },
  )
    .toString()
    .trim();
const host = 'http://127.0.0.1:43953';
const checkReports = process.env.TEST_P15_UI === '1';
const origin = checkReports
  ? host
  : (process.env.TEST_ORIGIN ?? 'http://127.0.0.1:5173');
const env = (file) => {
  const opts = parseEnv(readFileSync(file, 'utf8'));
  assert.equal(opts.PGHOST, '127.0.0.1');
  assert.equal(opts.PGPORT, '54439');
  return {
    ...process.env,
    ...opts,
    PGDATABASE: db,
    PORT: '43953',
    APP_ORIGIN: origin,
  };
};
execFileSync('docker', [
  'exec',
  name,
  'createdb',
  '-U',
  'postgres',
  '-O',
  'fynway_owner',
  db,
]);
for (const action of ['migrate', 'migrate', 'seed', 'seed'])
  execFileSync(process.execPath, ['apps/server/dist/operator.js', action], {
    env: env('.env.migrate'),
  });
const login = 'test-' + randomUUID();
const password = randomBytes(30).toString('hex');
sql(
  "INSERT INTO team_user (login,hash) VALUES ('" +
    login +
    "','" +
    (await hash(password)) +
    "')",
);
const child = spawn(process.execPath, ['apps/server/dist/index.js'], {
  env: {
    ...env('.env'),
    FYNWAY_SUGGESTIONS: '1',
    FYNWAY_LOYALTY: process.env.TEST_P28 === '1' ? '1' : '0',
    FYNWAY_REVIEWS: process.env.TEST_P22 === '1' ? '1' : '0',
    ...(checkReports ? { SERVE_CLIENT: '1' } : {}),
  },
  windowsHide: true,
});
const team = '/api/team';
async function call(
  path,
  status = 200,
  method = 'GET',
  body,
  jar = {},
  site = origin,
) {
  const r = await fetch(host + path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: site,
      cookie: jar.cookie ?? '',
      'x-csrf-token': jar.token ?? '',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await r.json();
  assert.equal(
    r.status,
    status,
    method + ' ' + path + ' ' + r.status + ' ' + result.error?.code,
  );
  const cookie = r.headers.get('set-cookie');
  if (cookie) {
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/i);
    jar.cookie = cookie.split(';')[0];
  }
  if (result.data?.csrfToken) jar.token = result.data.csrfToken;
  return result;
}
const path = team + '/places',
  id = fixtureId(1),
  one = path + '/' + id;
const anonymous = async () => {
  const jar = {};
  await call(team + '/session', 200, 'GET', undefined, jar);
  return jar;
};
const sign = async (name = login) => {
  const jar = await anonymous(),
    before = { ...jar };
  await call(team + '/login', 200, 'POST', { login: name, password }, jar);
  assert(jar.cookie !== before.cookie && jar.token !== before.token);
  await call(path, 401, 'GET', undefined, before);
  return jar;
};
async function verify() {
  await once(child.stdout, 'data', { signal: AbortSignal.timeout(6000) });
  if (process.env.TEST_P28 === '1') {
    const operator = (...args) =>
      execFileSync(
        process.execPath,
        ['apps/server/dist/operator.js', ...args],
        { env: env('.env.migrate') },
      );
    operator('showcase');
    return (await import('./loyalty.mjs')).loyaltyPilot({
      call,
      team: await sign(),
      operator,
      sql,
    });
  }
  for (const [url, m] of [
    [path, 'GET'],
    [one, 'GET'],
    [path, 'POST'],
    [one, 'PUT'],
    [one + '/publish', 'POST'],
    [one + '/unpublish', 'POST'],
  ])
    await call(url, 401, m);
  if (process.env.TEST_UI)
    await (
      await import('../../../tests/editor.mjs')
    ).editorFlow(origin, host, login, password);
  const second = 'test-' + randomUUID();
  sql(
    "INSERT INTO team_user(login,hash) VALUES ('" +
      second +
      "','" +
      (await hash(password)) +
      "')",
  );
  const a = await sign(),
    b = await sign(second);
  const get = async (url, jar = a) =>
    (await call(url, 200, 'GET', undefined, jar)).data;
  const send = async (url, data, status = 200, m = 'POST', jar = a) =>
    (await call(url, status, m, data, jar)).data;
  if (process.env.TEST_P22 === '1')
    await (await import('./reviews.mjs')).reviewPilot({ call, a, b, id });
  await call(path, 403, 'POST', {}, a, 'http://127.0.0.1:9999');
  await call(path, 403, 'POST', {}, { cookie: a.cookie });
  assert.equal((await get(path)).length, process.env.TEST_UI ? 7 : 6);
  await call(path + '?page=1&page=2', 400, 'GET', undefined, a);
  for (const suffix of ['', '/menu']) {
    const u = '/api/places/' + fixtureId(6) + suffix;
    const pub = await get(u, {});
    assert.deepEqual(await get(u), pub);
    assert(!JSON.stringify(pub).includes('PRIVATE'));
  }
  const search = (jar) => call('/api/places/search', 200, 'POST', {}, jar);
  const first = await search({});
  assert.deepEqual(first, await search(a));
  const p = await get(one);
  const save = (url, expectedVersion, draft, status = 200, jar = a) =>
    send(url, { expectedVersion, draft }, status, 'PUT', jar);
  for (const input of [
    { ...p.working, actor: id },
    { ...p.working, point: { lat: 99, lng: 1 } },
    { ...p.working, website: 'http://example.com' },
    { ...p.working, averageBillMinor: -1 },
    { ...p.working, hours: [] },
    { ...p.working, photos: [{ assetKey: 'other', alt: p.working.name }] },
    { ...p.working, menu: (await get(path + '/' + fixtureId(2))).working.menu },
  ])
    await save(one, 1, input, 422);
  assert.equal((await get(one)).version, 1);
  const point = { lat: 50.259, lng: 28.66 };
  const moved = await save(one, 1, { ...p.working, point });
  assert.equal(
    moved.working.sources.find((s) => s.scope === 'profile').checkedAt,
    null,
  );
  await save(one, 1, p.working, 409, b);
  await send(one + '/publish', { expectedVersion: 2 }, 422);
  assert.deepEqual((await get('/api/places/' + id)).point, p.working.point);
  moved.working.sources.find((s) => s.scope === 'profile').checkedAt =
    new Date().toISOString();
  await save(one, 2, moved.working);
  await send(one + '/publish', { expectedVersion: 3 });
  assert.deepEqual((await get('/api/places/' + id)).point, point);
  const draft = {
    name: p.working.name,
    address: p.working.address,
    point,
    categoryKeys: ['coffee'],
    sources: p.working.sources.filter((s) => s.scope === 'profile'),
  };
  const created = await send(path, { draft }, 201);
  const url = path + '/' + created.id,
    u = '/api/places/' + created.id;
  await call(u, 404);
  await send(url + '/publish', { expectedVersion: 1 });
  assert.equal((await get(u + '/menu', {})).kind, 'none');
  const menu = p.working.menu;
  delete menu.sections[0].id;
  delete menu.sections[0].items[0].id;
  await save(url, 2, { ...draft, menu, sources: p.working.sources });
  assert.equal((await get(u + '/menu', {})).kind, 'none');
  await send(url + '/publish', { expectedVersion: 3 });
  assert.equal((await get(u + '/menu', {})).kind, 'structured');
  const snapshot = sql('SELECT version FROM catalogue');
  sql(
    "ALTER TABLE change_log ADD CONSTRAINT test_audit_failure CHECK (action <> 'unpublish')",
  );
  await send(url + '/unpublish', { expectedVersion: 4 }, 503);
  assert.equal(sql('SELECT version FROM catalogue'), snapshot);
  assert.equal((await get(url)).version, 4);
  assert.equal((await get(u + '/menu', {})).kind, 'structured');
  sql('ALTER TABLE change_log DROP CONSTRAINT test_audit_failure');
  await send(url + '/unpublish', { expectedVersion: 4 });
  await call(u, 404);
  await call(u + '/menu', 404);
  assert.notEqual(
    (await search({})).meta.catalogVersion,
    first.meta.catalogVersion,
  );
  assert.equal(
    sql('SELECT count(*) FROM change_log'),
    process.env.TEST_UI ? '9' : '8',
  );
  const f6 = path + '/' + fixtureId(6);
  const pending = await get(f6);
  await save(f6, 1, pending.working);
  const prior = await search({});
  assert.equal(
    prior.data.find((p) => p.id === fixtureId(6)).averageBillMinor,
    25000,
  );
  const attempts = await Promise.all(
    [a, b].map(
      async (jar) =>
        (
          await fetch(host + f6 + '/publish', {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              origin,
              cookie: jar.cookie,
              'x-csrf-token': jar.token,
            },
            body: JSON.stringify({ expectedVersion: 2 }),
          })
        ).status,
    ),
  );
  assert.deepEqual(attempts.sort(), [200, 409]);
  assert.equal(
    Number((await search({})).meta.catalogVersion),
    Number(prior.meta.catalogVersion) + 1,
  );
  await (await import('./guests.mjs')).guests({ call, origin, host, team: a });
  await (await import('./owners.mjs')).owners({ call, origin, host, team: a });
  if (checkReports)
    await (
      await import('../../../tests/suggestions.mjs')
    ).reportFlow(host, login, password);
  else
    await (
      await import('./suggestions.mjs')
    ).checkInbox({ call, sql, origin, host, a, b, env });
  await send(team + '/logout', {});
  await call(path, 401, 'GET', undefined, a);
  sql("UPDATE team_session SET idle=now()-interval '1 minute'");
  await call(path, 401, 'GET', undefined, b);
  const c = await sign();
  sql('UPDATE team_user SET active=false');
  await call(path, 403, 'GET', undefined, c);
  const d = await anonymous();
  for (let i = 0; i < (process.env.TEST_UI ? 6 : 7) - Number(checkReports); i++)
    await send(
      team + '/login',
      { login, password: randomUUID() },
      401,
      'POST',
      d,
    );
  await send(
    team + '/login',
    { login, password: randomUUID() },
    429,
    'POST',
    d,
  );
  if (process.env.TEST_OFFLINE_UI === '1')
    await (
      await import('../../../tests/offline.mjs')
    ).offlineFlow(env('.env'), sql, fixtureId);
  console.log('A1–A8 and synthetic A9 transitions passed. Isolated DB', db);
}
try {
  await verify();
} finally {
  child.kill();
}
