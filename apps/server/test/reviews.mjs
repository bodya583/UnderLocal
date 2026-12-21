import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Called only from the disposable database harness, with two independent team sessions.
export async function reviewPilot({ call, a, b, id }) {
  const mine = '/api/me/reviews/' + id,
    team = '/api/team/reviews';
  const post = async (path, jar, data, status = 200) =>
    (await call(path, status, 'POST', data, jar)).data;
  const register = async () => {
    const jar = {};
    await call('/api/me/session', 200, 'GET', undefined, jar);
    await post('/api/me/register', jar, {
      login: randomUUID(),
      password: randomUUID(),
    });
    return jar;
  };
  const stats = async (count, average = null) => {
    const { data } = await call('/api/places/' + id + '/reviews');
    assert.deepEqual([data.count, data.average], [count, average]);
    for (const item of data.items)
      assert.deepEqual(Object.keys(item).sort(), [
        'id',
        'lang',
        'revision',
        'score',
        'text',
        'updated',
      ]);
  };
  const target = (r) => ({ id: r.id, revision: r.revision });
  const act = async (jar, data, status) =>
    (await post(mine, jar, data, status))?.review;
  const decide = async (jar, r, action, status = 200) =>
    post(
      team,
      jar,
      {
        action,
        ...target(r),
        reports: action === 'hide' ? 1 : 0,
        ...(['reject', 'hide'].includes(action) ? { reason: 'offTopic' } : {}),
      },
      status,
    );
  const author = await register(),
    reporter = await register(),
    third = await register();
  const sample = {
    action: 'submit',
    text: 'Тест перевірки версій.',
    score: 3,
    lang: 'uk',
  };
  await stats(0);
  let r = await act(author, sample);
  await act(author, sample, 409);
  await decide(
    { ...a, cookie: a.cookie + '; ' + author.cookie },
    r,
    'approve',
    403,
  );
  await decide(a, r, 'reject');
  await stats(0);
  const own = async () =>
    (await call(mine, 200, 'GET', undefined, author)).data.review;
  r = await act(author, {
    ...target(await own()),
    action: 'appeal',
    text: 'Повторна перевірка.',
  });
  await decide(a, r, 'approve', 403);
  await decide(b, r, 'approve');
  await stats(1);
  for (const [jar, score] of [
    [reporter, 2],
    [third, 1],
  ])
    await decide(a, await act(jar, { ...sample, score }), 'approve');
  await stats(3, 2);
  r = await act(author, {
    ...sample,
    ...target(await own()),
    action: 'edit',
    score: 4,
  });
  await stats(2);
  await decide(b, r, 'approve');
  await stats(3, 2.3);
  r = await own();
  await act(reporter, { ...target(r), action: 'report', reason: 'offTopic' });
  await stats(3, 2.3);
  await decide(a, r, 'hide');
  await stats(2);
  assert.ok((await own()).canAppeal);
  await act(author, { ...target(await own()), action: 'remove' });
  assert.equal(await own(), null);
  for (const jar of [reporter, third]) {
    const { data } = await call(mine, 200, 'GET', undefined, jar);
    await act(jar, { ...target(data.review), action: 'remove' });
  }
  await stats(0);
}
