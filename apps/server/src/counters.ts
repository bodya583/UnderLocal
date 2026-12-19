import type { PoolClient } from 'pg';
import {
  foodCounter,
  normalize,
  type Text,
} from '@underlocal/contracts/fynway';
import type { Draft } from '@underlocal/contracts/editor';
import { countersEnabled, Fault } from './db.ts';

export const counterColumn = countersEnabled
  ? '(SELECT row_to_json(h) FROM counter_context h WHERE h.place_id=p.id) AS counter,'
  : '';
export const counterFlag = countersEnabled
  ? 'EXISTS(SELECT FROM food_counter f WHERE f.place_id=p.id) AS "stationFood",'
  : '';

type Context = {
  name: Text | null;
  nonstop: boolean | null;
  checked_at: string | null;
};
export function exposeCounter(raw: Context | undefined | null, now: number) {
  if (!countersEnabled || !raw) return {};
  const checked = raw.checked_at ? Date.parse(raw.checked_at) : NaN;
  const host =
    raw.name && checked <= now && now - checked <= 30 * 86400000
      ? {
          name: raw.name,
          nonstop: raw.nonstop,
          checkedAt: new Date(checked).toISOString(),
        }
      : undefined;
  const value = foodCounter.safeParse({
    kind: 'station-food',
    ...(host ? { host } : {}),
  });
  return {
    counter: value.success
      ? value.data
      : foodCounter.parse({ kind: 'station-food' }),
  };
}
const reject = (code: string): never => {
  throw new Fault(422, 'VALIDATION', [{ path: 'stationFood', code }]);
};

// Only the local operator can enrol a unit. The ordinary place editor
// may change its food facts but cannot turn it into another business.
export async function checkCounter(
  db: PoolClient,
  id: string,
  d: Draft,
  publishing = false,
) {
  if (!countersEnabled) return;
  const name = normalize(d.name.original);
  const address = normalize(d.address?.original ?? '');
  const { rows } = await db.query(
    'SELECT place_id,approved_name,approved_address,lat,lng FROM food_counter',
  );
  const own = rows.find((r) => r.place_id === id);
  if (
    address &&
    rows.some(
      (r) =>
        r.place_id !== id &&
        r.approved_name === name &&
        r.approved_address === address,
    )
  )
    reject('DUPLICATE');
  if (!own) return;
  if (
    own.approved_name !== name ||
    own.approved_address !== address ||
    own.lat !== d.point?.lat ||
    own.lng !== d.point?.lng
  )
    reject('RANGE');
  if (!publishing) return;
  // Profile evidence covers the availability of prepared food or coffee.
  // Prices, schedule and menu have separate scopes checked by review().
  const profile = d.sources?.find((s) => s.scope === 'profile');
  const at = Date.parse(profile?.checkedAt ?? '');
  if (
    profile?.kind !== 'synthetic' ||
    !profile.reference.trim() ||
    !(at <= Date.now() && Date.now() - at <= 30 * 86400000) ||
    !d.categoryKeys?.length ||
    !d.hours?.some((h) => h.state === 'intervals')
  )
    reject('UNVERIFIED');
}
