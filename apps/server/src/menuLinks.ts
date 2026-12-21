import type { Router } from 'express';
import {
  destinationUrl,
  uuid,
  type OrderDestination,
  type MenuAccess,
} from '@underlocal/contracts/fynway';
import {
  permittedDestinations,
  orderLinks,
  type Draft,
} from '@underlocal/contracts/editor';
import { mode, atomic, Fault } from './db.ts';

type Selection = NonNullable<Draft['orderLinks']>;
function permittedDomain(host: string, demo: boolean) {
  if (demo) return host.endsWith('.test');
  return (
    !/\.(?:localhost|local|example|internal|invalid|test|onion)$/.test(host) &&
    !/(^|\.)example\.(?:com|org|net)$/.test(host)
  );
}

// Read once at startup. No request headers or client addresses are used.
export function publicOrigin(
  origin: string | undefined,
  appOrigin: string | undefined,
  demo: boolean,
) {
  if (
    !origin ||
    origin.length > 160 ||
    !destinationUrl.safeParse(origin + '/').success
  )
    return;
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    !permittedDomain(url.hostname, demo) ||
    (!demo && origin !== appOrigin)
  )
    return;
  return origin;
}
export function configuredOrigin(env: NodeJS.ProcessEnv, demo: boolean) {
  if (env.FYNWAY_MENU_LINKS !== '1' || env.FYNWAY_SPRINT_HOST) return;
  return publicOrigin(env.FYNWAY_MENU_ORIGIN, env.APP_ORIGIN, demo);
}
export const menuOrigin = configuredOrigin(process.env, mode === 'demo');

function directory() {
  const result = new Map<string, OrderDestination[]>();
  if (!menuOrigin || !process.env.FYNWAY_ORDER_DESTINATIONS) return result;
  try {
    const entries = permittedDestinations.parse(
      JSON.parse(process.env.FYNWAY_ORDER_DESTINATIONS),
    );
    for (const { placeId, ...target } of entries) {
      const url = new URL(target.url);
      if (
        url.origin === menuOrigin ||
        !permittedDomain(url.hostname, mode === 'demo')
      )
        throw Error();
      const choices = result.get(placeId) ?? [];
      if (
        choices.some((d) => d.action === target.action && d.url === target.url)
      )
        throw Error();
      choices.push(target);
      result.set(placeId, choices);
    }
    return result;
  } catch {
    console.warn(
      'Invalid FYNWAY_ORDER_DESTINATIONS. External ordering disabled.',
    );
    return new Map<string, OrderDestination[]>();
  }
}
const approved = directory();
export const choicesFor = (id: string) => approved.get(id) ?? [];
function permitted(id: string, d: OrderDestination) {
  return choicesFor(id).some(
    (c) =>
      c.url === d.url && c.action === d.action && c.provider === d.provider,
  );
}
export function currentLinks(id: string, stored: unknown): Selection {
  const parsed = orderLinks.safeParse(stored);
  return parsed.success ? parsed.data.filter((d) => permitted(id, d)) : [];
}
export function verifySelection(
  id: string,
  submitted: Selection,
  invalidate: boolean,
): Selection {
  return submitted.map((d) => {
    if (!permitted(id, d))
      throw new Fault(422, 'VALIDATION', [
        { path: 'orderLinks.' + d.action, code: 'UNVERIFIED' },
      ]);
    return {
      ...d,
      reviewedUrl: !invalidate && d.reviewedUrl === d.url ? d.url : null,
    };
  });
}
const canonicalMenu = (id: string) =>
  menuOrigin + '/places/' + uuid.parse(id) + '/menu';
export function publishedAccess(
  id: string,
  stored: unknown,
): MenuAccess | undefined {
  if (!menuOrigin) return;
  const orders = currentLinks(id, stored)
    .filter((d) => d.reviewedUrl === d.url)
    .map(({ action, url, provider }) => ({ action, url, provider }));
  return { url: canonicalMenu(id), orders };
}

export function mountMenuQr(guest: Router) {
  if (!menuOrigin) return;
  guest.get('/places/:id/menu-qr.svg', async (req, res) => {
    const place = uuid.safeParse(req.params.id);
    if (!place.success) throw new Fault(400, 'BAD_REQUEST');
    const lang = req.query.lang ?? 'uk';
    if (
      (lang !== 'uk' && lang !== 'en') ||
      Object.keys(req.query).some((k) => k !== 'lang')
    )
      throw new Fault(400, 'BAD_REQUEST');
    const name = await atomic(async (db) => {
      const { rows } = await db.query(
        "SELECT profile->'name' AS name FROM public_place WHERE id=$1 AND kind<>'none'",
        [place.data],
      );
      if (!rows.length) throw new Fault(404, 'NOT_FOUND');
      const title = rows[0].name;
      return title.lang === lang
        ? title.original
        : (title.translation ?? title.original);
    }, true);
    const { menuSvg } = await import('./menuSvg.ts');
    res
      .set({
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Content-Disposition':
          'inline; filename="fynway-' + place.data + '.svg"',
      })
      .type('image/svg+xml')
      .send(menuSvg(canonicalMenu(place.data), name, lang));
  });
}
