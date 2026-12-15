import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixtureId } from '@underlocal/contracts/demo';
export async function guests({ call, origin, host, team }) {
  const me = '/api/me';
  const get = async (jar, path = '/saved', code = 200) =>
    (await call(me + path, code, 'GET', undefined, jar)).data;
  const post = async (jar, path, body, status = 200) =>
    (await call(me + path, status, 'POST', body, jar)).data;
  const login = async (auth, action = '/register') => {
    const jar = {};
    await get(jar, '/session');
    const session = await post(jar, action, auth);
    assert.equal(session.user.role, 'guest');
    return jar;
  };
  const auth = { login: randomUUID(), password: randomUUID() };
  const a = await login(auth),
    other = await login(auth, '/login');
  const b = await login({ login: randomUUID(), password: randomUUID() });
  assert.equal(await get({}, '/status'), null);
  await get(team, '/saved', 401);
  await call('/api/team/places', 401, 'GET', undefined, a);
  await call('/api/owner/claims', 401, 'GET', undefined, a);
  await get(a, '/claims', 404);
  const one = fixtureId(1),
    two = fixtureId(2),
    three = fixtureId(3);
  const change = (jar, expectedVersion, input, status) =>
    post(jar, '/saved', { expectedVersion, ...input }, status);
  const add = { kind: 'add', id: one };
  await change({ ...a, token: '' }, 1, add, 403);
  await change(a, 1, { ...add, member: randomUUID() }, 422);
  await change(a, 1, { ...add, id: fixtureId(5) }, 404);
  assert.deepEqual((await change(a, 1, add)).ids, [one]);
  assert.equal((await change(other, 2, add)).version, 2);
  assert.deepEqual((await get(b)).ids, []);
  const merge = { kind: 'import', ids: [one, two, two], consent: true };
  await change(a, 2, { ...merge, consent: false }, 422);
  assert.deepEqual((await change(a, 2, merge)).ids, [one, two]);
  assert.deepEqual((await get(other)).ids, [one, two]);
  const [r1, r2] = await Promise.all(
    [a, other].map(
      async (jar) =>
        (
          await fetch(host + me + '/saved', {
            method: 'POST',
            headers: {
              origin,
              cookie: jar.cookie,
              'X-CSRF-Token': jar.token,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              kind: 'remove',
              id: one,
              expectedVersion: 3,
            }),
          })
        ).status,
    ),
  );
  assert.deepEqual([r1, r2].sort(), [200, 409]);
  await change(other, 3, merge, 409);
  assert.deepEqual(
    (await change(other, 4, { ...merge, ids: [one, three] })).ids,
    [two, three],
  );
  assert.deepEqual((await change(a, 5, { kind: 'clear' })).ids, []);
  assert.deepEqual((await change(other, 6, { kind: 'undo' })).ids, [
    two,
    three,
  ]);
  await post(other, '/logout', {});
  await get(other, '/saved', 401);
  const more = await login(auth, '/login');
  await post(a, '/delete', { confirm: true, password: randomUUID() }, 401);
  await post(a, '/delete', { confirm: true, password: auth.password });
  await get(more, '/saved', 401);
  assert.deepEqual((await get(b)).ids, []);
  console.log(
    'Guest isolation, concurrent removal, import consent, stale revisions, logout, undo and deletion passed',
  );
  if (process.env.TEST_UI)
    await (await import('../../../tests/guest.mjs')).guestFlow(origin, host);
}
