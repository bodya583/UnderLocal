import assert from 'node:assert/strict';
import test from 'node:test';
import { routeRequest } from '@underlocal/contracts/fynway';
import { routeFromProvider } from '../dist/routing.js';

const origin = { lat: 50.25465, lng: 28.65867 };
const point = { lat: 50.2552, lng: 28.6592 };
const id = '00000000-0000-4000-8000-000000000001';
const input = {
  origin,
  destinationId: id,
  revisionId: id,
  mode: 'walk',
  consent: true,
};
test('routing requires a separate action, public ID and supported mode', () => {
  assert.ok(routeRequest.safeParse(input).success);
  for (const change of [
    { consent: false },
    { destination: point },
    { mode: 'car' },
    { origin: { lat: 94, lng: 0 } },
  ])
    assert.ok(!routeRequest.safeParse({ ...input, ...change }).success);
});
test('local ORS boundary preserves missing time and rejects missing, stale or unrelated paths', async () => {
  const invoke = (payload, status = 200) =>
    routeFromProvider(
      input,
      point,
      new AbortController().signal,
      async (url, init) => {
        assert.equal(new URL(url).search, '');
        assert.equal(init.method, 'POST');
        assert.equal(init.redirect, 'error');
        assert.equal(JSON.parse(init.body).coordinates[0][0], origin.lng);
        return Response.json(payload, { status });
      },
    );
  // Isolated protocol examples only. Never used by a running catalogue.
  const geometry = {
    type: 'LineString',
    coordinates: [
      [28.65867, 50.25465],
      [28.65886, 50.2551],
      [28.6592, 50.2552],
    ],
  };
  const response = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry,
        properties: { summary: { distance: 86.4 } },
      },
    ],
  };
  const result = await invoke(response);
  assert.equal(result.durationSeconds, null);
  assert.equal(result.routeMeters, 86.4);
  assert.deepEqual(result.geometry, geometry);
  await assert.rejects(invoke({ error: { code: 2009 } }, 404), {
    code: 'NO_PATH',
  });
  await assert.rejects(invoke({}, 429), { code: 'RATE_LIMITED' });
  await assert.rejects(invoke({ ...response, metadata: { timestamp: 1 } }), {
    code: 'UNAVAILABLE',
  });
  geometry.coordinates[2] = [28.73, 50.24];
  await assert.rejects(invoke(response), { code: 'UNAVAILABLE' });
});
