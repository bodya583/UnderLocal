import type { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { atomic, Fault, mode } from './db.ts';
import { citiesEnabled, searchArea } from './cities.ts';
import {
  routeRequest,
  routeResponse,
  orsResult,
  orsIssue,
  distance,
  pilot,
  point,
  withinCity,
  type Point,
  type RouteRequest,
} from '@underlocal/contracts/fynway';

const localSite = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173');
export const routingEnabled =
  mode === 'demo' &&
  process.env.FYNWAY_ROUTING === 'local-ors' &&
  process.env.FYNWAY_ROUTING_REVIEWED === '1' &&
  process.env.PGHOST === '127.0.0.1' &&
  !!process.env.PGDATABASE?.startsWith('fynway_demo') &&
  !process.env.FYNWAY_SPRINT_HOST &&
  localSite.hostname === '127.0.0.1';

// Private pilot. No user-selectable URL, redirects, tracking, API key or hosted fallback.
const endpoint = 'http://127.0.0.1:8080/ors/v2/directions/foot-walking/geojson';
const unavailable = () => new Fault(503, 'UNAVAILABLE');
const noPath = () => new Fault(422, 'NO_PATH');
const quota = () => new Fault(429, 'RATE_LIMITED');

async function decode(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw unavailable();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512 * 1024) throw unavailable();
      parts.push(value);
    }
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function routeFromProvider(
  input: RouteRequest,
  destination: Point,
  signal: AbortSignal,
  send: typeof fetch = fetch,
) {
  const started = Date.now();
  try {
    const result = await send(endpoint, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/geo+json, application/json',
      },
      body: JSON.stringify({
        coordinates: [input.origin, destination].map((p) => [p.lng, p.lat]),
        instructions: false,
        units: 'm',
        radiuses: [100, 100],
      }),
    });
    if ([429, 408, 504].includes(result.status)) {
      await result.body?.cancel().catch(() => {});
      if (result.status === 429) throw quota();
      throw new Fault(504, 'ROUTE_TIMEOUT');
    }
    const raw = await decode(result);
    if (!result.ok) {
      const issue = orsIssue.safeParse(raw);
      if (issue.success && [2009, 2010, 2016].includes(issue.data.error.code))
        throw noPath();
      throw unavailable();
    }
    const parsed = orsResult.safeParse(raw);
    if (!parsed.success) throw unavailable();
    const time = parsed.data.metadata?.timestamp;
    if (
      time !== undefined &&
      (time < started - 30000 || time > Date.now() + 30000)
    )
      throw unavailable();
    const feature = parsed.data.features[0];
    if (!feature) throw noPath();
    const vertices = feature.geometry.coordinates;
    const near = (index: number, p: Point) => {
      const [lng, lat] = vertices[index];
      return distance({ lng, lat }, p) <= 105;
    };
    if (
      !near(0, input.origin) ||
      !near(vertices.length - 1, destination) ||
      vertices.some(([lng, lat]) => distance({ lng, lat }, destination) > 40000)
    )
      throw unavailable();
    return routeResponse.parse({
      destinationId: input.destinationId,
      mode: input.mode,
      geometry: feature.geometry,
      routeMeters: feature.properties.summary.distance,
      durationSeconds: feature.properties.summary.duration ?? null,
      requestedAt: new Date(started).toISOString(),
      provider: 'openrouteservice',
      attribution: '© OpenStreetMap contributors',
    });
  } catch (e) {
    if (signal.aborted) throw new Fault(504, 'ROUTE_TIMEOUT');
    throw e instanceof Fault ? e : unavailable();
  }
}

async function published(input: RouteRequest) {
  return atomic(async (db) => {
    const area = await searchArea(db, '$1');
    const params = citiesEnabled
      ? [pilot, input.destinationId]
      : [input.destinationId];
    const {
      rows: [row],
    } = await db.query(
      'SELECT p.lat,p.lng,p.revision_id,p.published_at FROM public_place p WHERE p.id=$' +
        params.length +
        area,
      params,
    );
    if (!row) throw new Fault(404, 'NOT_FOUND');
    if (row.revision_id !== input.revisionId)
      throw new Fault(409, 'VERSION_CONFLICT');
    const result = point.safeParse({ lat: row.lat, lng: row.lng });
    if (!result.success || !withinCity(pilot, result.data)) throw noPath();
    return {
      point: result.data,
      publishedAt: row.published_at.getTime() as number,
    };
  }, true);
}

export function mountRouting(guest: Router) {
  const limit = rateLimit({
    windowMs: 60000,
    limit: 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(quota()),
  });
  let active = 0;
  guest.post('/directions', limit, async (req, res) => {
    if (req.get('Origin') !== localSite.origin)
      throw new Fault(403, 'FORBIDDEN');
    if (Object.keys(req.query).length || !req.is('application/json'))
      throw new Fault(400, 'BAD_REQUEST');
    if (req.body?.mode !== 'walk') throw new Fault(422, 'UNSUPPORTED_MODE');
    const parsed = routeRequest.safeParse(req.body);
    if (!parsed.success) throw new Fault(422, 'VALIDATION');
    const input = parsed.data;
    if (!withinCity(pilot, input.origin)) throw new Fault(422, 'OUTSIDE_AREA');
    if (active >= 3) throw quota();
    active++;
    const controller = new AbortController();
    const stop = () => controller.abort();
    res.once('close', stop);
    const timer = setTimeout(stop, 6500);
    try {
      const dest = await published(input);
      if (controller.signal.aborted) throw new Fault(504, 'ROUTE_TIMEOUT');
      // Avoid holding an open database transaction across provider I/O.
      const path = await routeFromProvider(
        input,
        dest.point,
        controller.signal,
      );
      const latest = await published(input);
      if (latest.publishedAt !== dest.publishedAt)
        throw new Fault(409, 'VERSION_CONFLICT');
      if (controller.signal.aborted) throw new Fault(504, 'ROUTE_TIMEOUT');
      res.json({ data: path });
    } finally {
      clearTimeout(timer);
      res.off('close', stop);
      active--;
    }
  });
}
