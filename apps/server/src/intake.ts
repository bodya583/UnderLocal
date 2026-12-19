import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { PoolClient } from 'pg';
import { draft, type IntakeRow } from '@underlocal/contracts/editor';
import { normalize, pilot, withinCity } from '@underlocal/contracts/fynway';
import { Fault, mode } from './db.ts';
import { validate } from './edit.ts';
import { saveRevision } from './revision.ts';
import { leads } from './zhytomyr.ts';

function identity(name: string, address: string) {
  return (
    normalize(name) +
    '|' +
    normalize(address)
      .replace(/^(вул\.?|вулиця|майдан|площа|просп\.?|проспект)\s+/u, '')
      .replace(/[^\p{L}\d]/gu, '')
  );
}

async function directory(db: PoolClient): Promise<IntakeRow[]> {
  const { rows } = await db.query<{
    id: string;
    name: string;
    address: string | null;
  }>(`
  SELECT p.id, r.profile->'name'->>'original' AS name, r.profile->'address'->>'original' AS address
  FROM place p JOIN revision r ON r.id IN (p.working,p.published) ORDER BY p.id`);
  const ids = new Set(rows.map((r) => r.id));
  const index = new Map(
    rows
      .filter((r) => r.address)
      .map((r) => [identity(r.name, r.address!), r.id]),
  );
  return leads.map(({ id, draft: d, note, map }) => {
    const name = d.name.original,
      address = d.address!.original;
    return {
      id,
      name,
      address,
      website: d.website!,
      map,
      note,
      hasPoint: !!d.point,
      existingId: ids.has(id)
        ? id
        : (index.get(identity(name, address)) ?? null),
    };
  });
}

// Called inside the same transaction as the team session and CSRF checks.
export async function intake(db: PoolClient, req: Request, actor: string) {
  if (mode !== 'live' || !['GET', 'POST'].includes(req.method))
    throw new Fault(404, 'NOT_FOUND');
  if (Object.keys(req.query).length) throw new Fault(400, 'BAD_REQUEST');
  if (req.method === 'GET')
    return { status: 200, body: { data: await directory(db) } };
  const lead = leads.find((l) => l.id === req.body?.id);
  if (!lead || Object.keys(req.body).length !== 1)
    throw new Fault(400, 'BAD_REQUEST');
  await db.query('SELECT pg_advisory_xact_lock(542394)');
  const match = (await directory(db)).find((r) => r.id === lead.id);
  if (match?.existingId)
    return { status: 200, body: { data: { id: match.existingId } } };
  const id = lead.id,
    rev = randomUUID();
  const value = await validate(db, id, draft.parse(lead.draft));
  if (value.sources.length || (value.point && !withinCity(pilot, value.point)))
    throw new Fault(422, 'VALIDATION');
  await db.query('INSERT INTO place(id,working) VALUES($1,$2)', [id, rev]);
  await saveRevision(db, id, rev, value);
  await db.query(
    "INSERT INTO change_log(actor,place_id,action,version) VALUES($1,$2,'create',1)",
    [actor, id],
  );
  return { status: 201, body: { data: { id } } };
}
