import assert from 'node:assert/strict';
const base = (process.env.BASE_URL ?? 'http://127.0.0.1:5173') + '/api/';
async function api(path, body, status = 200, media = 'application/json') {
  const r = await fetch(
    base + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': media },
          body: JSON.stringify(body),
        },
  );
  assert.equal(r.status, status, path);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const result = await r.json();
  assert.doesNotMatch(
    JSON.stringify(result),
    /PRIVATE|password|sources|working|operator|csrfToken/,
  );
  return result;
}
const search = (s, status, media) => api('places/search', s, status, media);
const ids = (r) => r.data.map((p) => Number(p.id.slice(-1))).join('');
const origin = { lat: 50.25, lng: 28.65 };
const coffee = { category: 'coffee' };
assert.equal((await api('ready')).data.mode, 'demo');
assert.equal((await api('categories')).data.length, 3);
let all = await search({});
assert.equal(ids(all), '12346');
assert(all.data.every((p) => p.distanceMeters === null));
assert.equal(
  ids(
    await search({
      ...coffee,
      averageBillMaxMinor: 20000,
      origin,
      radiusMeters: 1000,
    }),
  ),
  '1',
);
assert.equal(ids(await search({ averageBillMaxMinor: 20000 })), '14');
assert.equal(
  ids(await search({ ...coffee, origin, radiusMeters: 500 })),
  '162',
);
assert.deepEqual(
  (await search({ ...coffee, origin, radiusMeters: 1000 })).data.map(
    (p) => p.distanceMeters,
  ),
  [0, 0, 445, 667],
);
for (const s of [
  { radiusMeters: 500 },
  { origin, radiusMeters: 501 },
  { unknown: true },
  { category: 'soda' },
  { origin: { lat: 28 } },
  { q: 'x'.repeat(81) },
])
  await search(s, 422);
await search({}, 415, 'text/plain');
await search({ q: 'a'.repeat(17000) }, 413);
for (const [q, id] of [
  [' ТЕСТ  F2 ', '2'],
  ['test f1', '1'],
  ['%', ''],
  ['Жовток', '1'],
])
  assert.equal(ids(await search({ q })), id);
for (const [i, expected] of ['12', '36', ''].entries())
  assert.equal(
    ids(await search({ ...coffee, page: i + 1, pageSize: 2 })),
    expected,
  );
for (let n = 1; n <= 7; n++) {
  const path = 'places/00000000-0000-4000-8000-00000000000' + n;
  const status = [5, 7].includes(n) ? 404 : 200;
  const p = await api(path, undefined, status);
  const m = await api(path + '/menu', undefined, status);
  if (status === 200) assert.equal(m.data.revisionId, p.data.revisionId);
  if (n === 3) assert.equal(m.data.kind, 'none');
  if (n === 6) assert.equal(p.data.averageBillMinor, 25000);
}
await api('places/foo', undefined, 400);
console.log('PostgreSQL HTTP search, menus, publication and validation passed');
