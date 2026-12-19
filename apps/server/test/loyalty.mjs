import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pilotPlaces, loyaltyRules } from '@underlocal/contracts/loyalty';

// Called only on the isolated database built by access.mjs.
export async function loyaltyPilot({ call, team, operator, sql }) {
  const [a, b] = pilotPlaces;
  const get = async (jar, path, status = 200) =>
    (await call(path, status, 'GET', undefined, jar)).data;
  const post = async (jar, path, body, status = 200) =>
    (await call(path, status, 'POST', body, jar)).data;
  const account = async (role, existing) => {
    const auth = existing ?? { login: randomUUID(), password: randomUUID() };
    const jar = {};
    await get(jar, '/api/' + role + '/session');
    await post(jar, '/api/' + role + (existing ? '/login' : '/register'), auth);
    return { jar, auth };
  };
  const guest = await account('me'),
    one = await account('owner'),
    two = await account('owner');
  const second = await account('owner', one.auth);
  const path = '/api/me/loyalty/' + a,
    desk = '/api/owner/loyalty/' + a;
  await get({}, path, 401);
  await get(guest.jar, path, 403);
  for (const [person, place] of [
    [one, a],
    [two, b],
  ]) {
    const claim = await post(person.jar, '/api/owner/claims', {
      placeId: place,
      consent: true,
      channel: 'onsite',
    });
    await post(team, '/api/team/claims/' + claim.id + '/decision', {
      approve: true,
      authority: true,
      outlet: true,
    });
    await get(person.jar, '/api/owner/loyalty/' + place, 403);
    await operator(
      'loyalty-pilot',
      guest.auth.login,
      person.auth.login,
      place.slice(-2),
    );
  }
  const join = () => ({
    action: 'join',
    key: randomUUID(),
    rules: loyaltyRules,
    consent: true,
  });
  const consent = join();
  await post(guest.jar, path, { ...consent, consent: false }, 422);
  await post({ ...guest.jar, token: '' }, path, consent, 403);
  const { card } = await post(guest.jar, path, consent);
  assert.equal((await post(guest.jar, path, consent)).result, 'duplicate');
  const op = (action, target) => ({
    action,
    key: randomUUID(),
    code: card.code,
    target,
  });
  await post(two.jar, desk, op('issue'), 403);
  await post(two.jar, '/api/owner/loyalty/' + b, op('issue'), 404);
  await post(guest.jar, path, op('issue'), 422);
  await get({}, '/api/places/' + a);
  assert.equal((await get(guest.jar, path)).card.balance, 0);
  const issue = op('issue');
  const pair = await Promise.all(
    [one, second].map((x) => post(x.jar, desk, issue)),
  );
  assert.deepEqual(pair.map((x) => x.result).sort(), [
    'completed',
    'duplicate',
  ]);
  await post(one.jar, desk, { ...issue, action: 'redeem' }, 409);
  for (let i = 0; i < 4; i++) await post(one.jar, desk, op('issue'));
  const debits = [op('redeem'), op('redeem')];
  const race = await Promise.all(
    [one, second].map((x, i) => post(x.jar, desk, debits[i])),
  );
  assert.deepEqual(race.map((x) => x.result).sort(), ['completed', 'rejected']);
  const used = race.findIndex((x) => x.result === 'completed');
  const replay = await post(one.jar, desk, {
    ...debits[used],
    key: debits[used].key.toUpperCase(),
  });
  assert.equal(replay.card.balance, 0);
  assert.equal(replay.result, 'duplicate');
  assert.equal(
    replay.events.filter((e) => e.rejection === 'insufficient').length,
    1,
  );
  const own = await get(guest.jar, path);
  assert.equal(own.events.length, 6);
  assert.ok(own.events.every((e) => !('mine' in e) && !e.rejection));
  const target = own.events.at(-1).id;
  assert.equal(
    (await post(one.jar, desk, op('reverse', own.events[0].id))).rejection,
    'insufficient',
  );
  await post(guest.jar, path, op('dispute', target));
  assert.ok((await get(one.jar, desk)).pending.includes(card.code));
  assert.equal(
    (await post(one.jar, desk, op('reverse', target))).card.balance,
    5,
  );
  assert.equal(
    (await post(one.jar, desk, op('reverse', target))).rejection,
    'alreadyHandled',
  );
  assert.equal(
    (await post(one.jar, desk, debits[1 - used])).rejection,
    'insufficient',
  );
  assert.equal((await post(guest.jar, path, op('leave'))).card.state, 'closed');
  assert.equal((await post(one.jar, desk, op('issue'))).rejection, 'closed');
  await get({}, '/api/places/' + a + '/menu');
  const other = await post(guest.jar, '/api/me/loyalty/' + b, join());
  const otherCmd = { ...op('issue'), code: other.card.code };
  const otherDesk = '/api/owner/loyalty/' + b;
  await post(two.jar, otherDesk, otherCmd);
  await sql(
    "UPDATE loyalty_card SET joined=joined-interval '31 days',expires=expires-interval '31 days' WHERE place_id='" +
      b +
      "'",
  );
  const expired = await post(two.jar, otherDesk, {
    ...otherCmd,
    key: randomUUID(),
    action: 'redeem',
  });
  assert.equal(expired.rejection, 'expired');
  assert.equal(expired.card.balance, 0);
  await sql(
    "UPDATE loyalty_card SET joined=joined-interval '31 days',expires=expires-interval '31 days' WHERE place_id='" +
      b +
      "'",
  );
  await operator('purge-loyalty');
  assert.equal((await get(guest.jar, '/api/me/loyalty/' + b)).card, null);
  await sql("UPDATE membership SET revoked=now() WHERE place_id='" + a + "'");
  await get(one.jar, desk, 403);
  console.log(
    'P28 passed: two outlets, consent, concurrency, reversal, dispute, closure, expiry and purge',
  );
}
