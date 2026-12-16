import type { RequestHandler } from 'express';
import { db } from '../db.ts';

const selectVenues = `SELECT slug, name, address, tags, check_min AS "checkMin",
  check_max AS "checkMax", menu_url AS "menuUrl", latitude, longitude FROM venues`;

export const listVenues: RequestHandler = async (_req, res) => {
  const { rows } = await db.query(selectVenues + ' ORDER BY slug');
  res.json(rows);
};

export const getVenue: RequestHandler<{ slug: string }> = async (req, res) => {
  const { rows } = await db.query(selectVenues + ' WHERE slug = $1', [
    req.params.slug,
  ]);
  if (!rows.length) return res.status(404).json({ error: 'Venue not found' });
  return res.json(rows[0]);
};
