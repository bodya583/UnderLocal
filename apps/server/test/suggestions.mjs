import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { fixtureId } from '@underlocal/contracts/demo';

export async function checkInbox({ call, sql, origin, host, a, b, env }) {
  const pub = '/api/suggestions',
    team = '/api/team/suggestions';
  const send = (body, status = 202) => call(pub, status, 'POST', body);
  const list = async () => (await call(team, 200, 'GET', undefined, a)).data;
  const read = async (id) => (await call('/api/places/' + id + '/menu')).data;
  const placeId = fixtureId(4);
  const menu = await read(placeId);
  const price = {
    kind: 'correction',
    field: 'price',
    placeId,
    revisionId: menu.revisionId,
    itemId: menu.sections[0].items[0].id,
    priceMinor: 39800,
  };
  const hours = {
    kind: 'correction',
    field: 'hours',
    placeId,
    revisionId: menu.revisionId,
    note: 'У суботу з 9 ранку',
  };
  const candidate = {
    kind: 'new',
    field: 'branch',
    lang: 'uk',
    name: 'Гілка',
    address: 'вул. Друга, 9',
  };
  assert.equal((await call(pub + '/status')).data.enabled, true);
  await call(team, 401);
  await call('/api/owner/suggestions', 401);
  await call(pub, 403, 'POST', candidate, {}, 'http://127.0.0.1:5000');
  await send({ ...candidate, note: 'https://example.org' }, 422);
  await send({ ...hours, placeId: fixtureId(5) }, 404);
  await send({ ...price, itemId: fixtureId(5) }, 404);
  await send({ ...price, revisionId: fixtureId(5) }, 409);
  await send({ ...price, priceMinor: -250 }, 422);
  const responses = await Promise.all([
    send(candidate),
    send({ ...candidate, name: '  гІлка  ', note: 'Ще одна підказка' }),
  ]);
  assert.deepEqual(responses[0], responses[1]);
  assert.deepEqual(responses[0].data, { received: true });
  await send(hours);
  await send(price);
  const tickets = await list();
  assert.equal(tickets.length, 3);
  const pick = (f) => tickets.find((t) => t.body.field === f);
  const review = (row, fields, status = 200, jar = a) =>
    call(
      team + '/' + row.id + '/review',
      status,
      'POST',
      { expectedVersion: 1, ...fields },
      jar,
    );
  await review(pick('hours'), { action: 'reject', reason: 'unrelated' }, 403, {
    cookie: a.cookie,
  });
  await review(pick('hours'), {
    action: 'merge',
    targetId: placeId,
    targetVersion: pick('hours').placeVersion,
  });
  const matches = await call(
    team + '/places?q=' + encodeURIComponent('Гілка'),
    200,
    'GET',
    undefined,
    a,
  );
  assert(!matches.data.length);
  const race = await Promise.all(
    [a, b].map((jar) =>
      fetch(host + team + '/' + pick('branch').id + '/review', {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          'x-csrf-token': jar.token,
          cookie: jar.cookie,
        },
        body: JSON.stringify({ action: 'draft', expectedVersion: 1 }),
      }),
    ),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const id = (await race.find((r) => r.status === 200).json()).data.resultId;
  await call('/api/places/' + id, 404);
  assert.equal(
    sql("SELECT count(*) FROM change_log WHERE place_id='" + id + "'"),
    '1',
  );
  assert.equal(
    sql(
      "SELECT count(*) FROM suggestion_log WHERE ticket='" +
        pick('branch').id +
        "'",
    ),
    '1',
  );
  await review(pick('price'), {
    action: 'draft',
    targetVersion: pick('price').placeVersion,
  });
  const working = (
    await call('/api/team/places/' + placeId, 200, 'GET', undefined, a)
  ).data;
  assert.equal(working.working.menu.sections[0].items[0].priceMinor, 39800);
  assert.equal(
    working.working.sources.find((x) => x.scope === 'menu').checkedAt,
    null,
  );
  assert.deepEqual(await read(placeId), menu);
  await send({ ...price, priceMinor: 40100 });
  const [stale] = await list();
  // Simulate a replacement revision with the reported item removed.
  const removed = {
    ...working.working,
    menu: { kind: 'none', sections: [], photo: null },
    sources: working.working.sources.filter((v) => v.scope !== 'menu'),
  };
  const path = '/api/team/places/' + placeId;
  const saved = await call(
    path,
    200,
    'PUT',
    { draft: removed, expectedVersion: working.version },
    a,
  );
  await call(
    path + '/publish',
    200,
    'POST',
    { expectedVersion: saved.data.version },
    a,
  );
  assert.equal((await list())[0].currentItem, null);
  await review(
    stale,
    { action: 'draft', targetVersion: stale.placeVersion },
    409,
  );
  await review(stale, { action: 'reject', reason: 'obsolete' });
  assert.equal((await list()).length, 0);
  await send(price, 409);
  await send(price, 429);
  assert.equal(
    (await call(team + '?status=closed', 200, 'GET', undefined, a)).data.length,
    4,
  );
  sql("UPDATE suggestion SET created_at=now()-interval '31 days'");
  assert.equal(
    (await call(team + '?status=closed', 200, 'GET', undefined, a)).data.length,
    0,
  );
  execFileSync(
    process.execPath,
    ['apps/server/dist/operator.js', 'purge-notes'],
    { env: env('.env.migrate') },
  );
  assert.equal(sql('SELECT count(*) FROM suggestion'), '0');
  assert.equal(sql('SELECT count(*) FROM suggestion_log'), '4');
  const disabled = spawn(process.execPath, ['apps/server/dist/index.js'], {
    env: { ...env('.env'), PORT: '43954', FYNWAY_SUGGESTIONS: '0' },
    windowsHide: true,
  });
  try {
    await once(disabled.stdout, 'data', { signal: AbortSignal.timeout(10000) });
    const get = (path) =>
      fetch('http://127.0.0.1:43954' + path, { headers: { cookie: a.cookie } });
    assert.equal(
      (await (await get(pub + '/status')).json()).data.enabled,
      false,
    );
    assert.equal((await get(team)).status, 404);
    assert.equal(
      (await fetch('http://127.0.0.1:43954' + pub, { method: 'POST' })).status,
      404,
    );
    assert.equal((await get('/api/team/places')).status, 200);
    assert.equal((await get('/api/places/' + placeId)).status, 200);
  } finally {
    disabled.kill();
  }
  console.log(
    'P15: private review, duplicate, concurrent draft, stale price, retention and disabled paths passed',
  );
}
