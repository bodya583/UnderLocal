import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { fixtureId } from '@underlocal/contracts/demo';
export async function owners({ call, origin, host, team }) {
  const owner = '/api/owner',
    staff = '/api/team',
    one = fixtureId(1),
    two = fixtureId(2);
  const get = async (jar, url, status = 200) =>
    (await call(url, status, 'GET', undefined, jar)).data;
  const post = async (jar, url, body, status = 200) =>
    (await call(url, status, 'POST', body, jar)).data;
  const create = async () => {
    const jar = {},
      auth = { login: randomUUID(), password: randomUUID() };
    await get(jar, owner + '/session');
    await post({ ...jar, token: '' }, owner + '/register', auth, 403);
    await post(jar, owner + '/register', auth);
    return { jar, auth };
  };
  const { jar: a, auth } = await create(),
    { jar: b } = await create();
  const claims = owner + '/claims',
    queue = staff + '/claims';
  const url = (id) => owner + '/places/' + id;
  const submit = (id, data, status) =>
    post(a, url(id) + '/proposals', data, status);
  const apply = (jar, placeId, status) =>
    post(jar, claims, { placeId, channel: 'onsite', consent: true }, status);
  const approve = {
    approve: true,
    outlet: true,
    authority: true,
    note: 'testing-private',
  };
  const decide = (id, body = approve, status) =>
    post(team, queue + '/' + id + '/decision', body, status);
  const review = (id, body = { approve: true, verified: true }, status) =>
    post(team, staff + '/proposals/' + id + '/decision', body, status);
  const deny = { approve: false, reason: 'test reason' };
  await get(a, queue, 401);
  await get(team, claims, 401);
  await get({}, url(one), 401);
  await get(a, url(one), 403);
  await apply(a, fixtureId(5), 404);
  await post(
    a,
    claims,
    { placeId: one, channel: 'onsite', consent: false },
    422,
  );
  const attempts = await Promise.all(
    [1, 2].map(
      async () =>
        (
          await fetch(host + claims, {
            method: 'POST',
            headers: {
              cookie: a.cookie,
              origin,
              'content-type': 'application/json',
              'x-csrf-token': a.token,
            },
            body: JSON.stringify({
              placeId: one,
              channel: 'onsite',
              consent: true,
            }),
          })
        ).status,
    ),
  );
  assert.deepEqual(attempts.sort(), [200, 409]);
  const c = (await get(a, claims)).claims[0];
  await get(a, url(one), 403);
  await decide(c.id, { approve: true }, 422);
  await decide(c.id, deny);
  assert.equal((await get(a, claims)).claims[0].reason, deny.reason);
  await decide((await apply(a, one)).id);
  await decide((await apply(a, two)).id);
  await get(b, url(one), 403);
  await get(b, url(two), 403);
  await decide((await apply(b, two)).id);
  await get(b, url(two));
  assert.equal((await get(b, claims)).claims.length, 1);
  assert(!JSON.stringify(await get(a, claims)).includes('testing-private'));
  const tmp = await apply(b, one);
  await post(b, claims + '/' + tmp.id + '/withdraw', {});
  await decide(tmp.id, approve, 409);
  const x = await get(a, url(one)),
    y = await get(a, url(two));
  assert.deepEqual(x.draft.sources, []);
  const change = {
    expectedVersion: x.version,
    draft: { ...x.draft, averageBillMinor: 24500 },
  };
  await submit(
    one,
    { ...change, draft: { ...change.draft, menu: y.draft.menu } },
    403,
  );
  await submit(
    one,
    { ...change, draft: { ...change.draft, sources: [{}] } },
    422,
  );
  const first = await submit(one, change);
  await submit(one, change, 409);
  await review(first.id, deny);
  assert.equal((await get(a, url(one))).latest.reason, deny.reason);
  const q = await submit(one, change);
  const live = '/api/places/' + one,
    privateUrl = staff + '/places/' + one;
  const prior = (await get({}, live)).averageBillMinor;
  assert.notEqual(prior, 24500);
  await review(q.id);
  assert.equal((await get({}, live)).averageBillMinor, prior);
  const current = await get(team, privateUrl);
  assert.equal(current.working.averageBillMinor, 24500);
  await post(
    team,
    privateUrl + '/publish',
    { expectedVersion: current.version },
    422,
  );
  for (const s of current.working.sources)
    s.checkedAt = new Date(Date.now() - 3000).toISOString();
  const checked = (
    await call(
      privateUrl,
      200,
      'PUT',
      { expectedVersion: current.version, draft: current.working },
      team,
    )
  ).data;
  await post(team, privateUrl + '/publish', {
    expectedVersion: checked.version,
  });
  assert.equal((await get({}, live)).averageBillMinor, 24500);
  await submit(one, change, 409);
  const next = await submit(two, {
    expectedVersion: y.version,
    draft: { ...y.draft, averageBillMinor: 34500 },
  });
  const other = staff + '/places/' + two;
  await call(
    other,
    200,
    'PUT',
    { expectedVersion: y.version, draft: (await get(team, other)).working },
    team,
  );
  await review(next.id, undefined, 409);
  await review(next.id, deny);
  const m = (await get(team, queue)).grants.find((g) => g.placeId === one);
  const revoke = () =>
    post(team, staff + '/memberships/' + m.id + '/revoke', { reason: 'test' });
  if (process.env.TEST_UI)
    await (
      await import('../../../tests/owner.mjs')
    ).ownerFlow(origin, host, auth, one, revoke, team);
  else await revoke();
  await get(a, url(one), 403);
  await submit(one, change, 403);
  await get(a, url(two));
  await get(b, url(two));
  assert.equal(
    (await get(a, claims)).places.length,
    process.env.TEST_UI ? 2 : 1,
  );
  await post(a, claims + '/' + (await apply(a, one)).id + '/withdraw', {});
  await apply(a, one, 429);
  console.log(
    'P12 scoped grants, private decisions, moderation, publication, concurrent edits and revocation passed',
  );
}
