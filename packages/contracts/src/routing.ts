import { z } from 'zod';
import { point, uuid } from './models.js';

export const routeRequest = z.strictObject({
  origin: point,
  destinationId: uuid,
  revisionId: uuid,
  mode: z.literal('walk'),
  consent: z.literal(true),
});
export type RouteRequest = z.infer<typeof routeRequest>;
export const pathLifetime = 5 * 60 * 1000;
const geometry = z.object({
  type: z.literal('LineString'),
  coordinates: z
    .array(
      z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
    )
    .min(2)
    .max(10000),
});
const routeMeters = z.number().positive().max(100000);
const duration = z.number().positive().max(86400);
export const routeResponse = z.strictObject({
  destinationId: uuid,
  mode: z.literal('walk'),
  geometry,
  routeMeters,
  durationSeconds: duration.nullable(),
  provider: z.literal('openrouteservice'),
  attribution: z.literal('© OpenStreetMap contributors'),
  requestedAt: z.iso.datetime(),
});
export type RouteResponse = z.infer<typeof routeResponse>;

// Strip all unrelated provider properties, including raw query and metadata.
export const orsResult = z.object({
  type: z.literal('FeatureCollection'),
  metadata: z.object({ timestamp: z.number().optional() }).optional(),
  features: z
    .array(
      z.object({
        type: z.literal('Feature'),
        geometry,
        properties: z.object({
          summary: z.object({
            distance: routeMeters,
            duration: duration.nullish(),
          }),
        }),
      }),
    )
    .max(1),
});
export const orsIssue = z.object({ error: z.object({ code: z.int() }) });
