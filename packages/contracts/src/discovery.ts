import type { PlaceSummary, Results } from './models.js';
import type { Filters } from './search.js';
import { options } from './features.js';
import { categories } from './search.js';
import { fromMenu } from './menuChoices.js';

export class CatalogueChanged extends Error {}

// Validate the server set before the client's exact radius, budget and menu
// refinements. Never sample a partial page, mixed snapshots or duplicate IDs.
export async function allMatches(
  first: Results,
  fetchPage: (page: number) => Promise<Results>,
) {
  const { total, catalogVersion, pageSize, mode } = first.meta;
  const rows: PlaceSummary[] = [];
  const ids = new Set<string>();
  for (let page = 1; ; page++) {
    const { data, meta } = page === 1 ? first : await fetchPage(page);
    if (
      meta.catalogVersion !== catalogVersion ||
      meta.total !== total ||
      meta.mode !== mode ||
      meta.page !== page ||
      meta.pageSize !== pageSize ||
      data.length !== Math.min(pageSize, total - rows.length)
    )
      throw new CatalogueChanged();
    for (const place of data) {
      if (ids.has(place.id)) throw new CatalogueChanged();
      ids.add(place.id);
      rows.push(place);
    }
    if (meta.hasMore !== rows.length < total) throw new CatalogueChanged();
    if (!meta.hasMore) return rows;
  }
}

type Choice = (typeof categories | typeof fromMenu)[number]['key'];
export type Criteria = Filters & {
  picks?: Choice[];
  averageBillMinMinor?: number | null;
};
export function reasonFor(place: PlaceSummary, filters: Criteria) {
  const item = place.matchedDishes?.[0];
  if (item) return { key: 'dish', item } as const;
  const selected =
    filters.picks ?? (filters.category ? [filters.category] : []);
  const category = [...categories, ...fromMenu].find(
    (c) =>
      selected.includes(c.key) &&
      [...place.categoryKeys, ...(place.menuChoices ?? [])].includes(c.key),
  );
  if (category) return { key: 'category', category } as const;
  const feature = options.find(
    (o) => filters.include?.includes(o.key) && place.features?.includes(o.key),
  );
  if (feature) return { key: 'feature', feature } as const;
  if (filters.radiusMeters && place.distanceMeters !== null)
    return { key: 'radius', meters: place.distanceMeters } as const;
  if (
    (filters.averageBillMinMinor || filters.averageBillMaxMinor) &&
    place.averageBillMinor !== null
  )
    return { key: 'budget', amount: place.averageBillMinor } as const;
  if (filters.q.trim()) return { key: 'query' } as const;
  if (
    filters.exclude?.length ||
    filters.include?.length ||
    filters.lateOpen ||
    filters.openAt ||
    Object.keys(filters.amenities ?? {}).length
  )
    return { key: 'filters' } as const;
  return { key: 'catalogue' } as const;
}

// Randomness is injected for deterministic tests. Only an immediately
// preceding choice is excluded, and only when another match exists.
export function pickMatch(
  set: Results,
  filters: Criteria,
  previous?: string,
  random = Math.random,
) {
  const { data, meta } = set;
  if (meta.hasMore || data.length !== meta.total || meta.page !== 1)
    throw new CatalogueChanged();
  if (!data.length) return null;
  const candidates =
    previous && data.length > 1 ? data.filter((p) => p.id !== previous) : data;
  const place =
    candidates.length === 1
      ? candidates[0]
      : candidates[Math.floor(random() * candidates.length)];
  return {
    id: place.id,
    reason: reasonFor(place, filters),
    catalogVersion: meta.catalogVersion,
  };
}
