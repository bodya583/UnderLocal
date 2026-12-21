import { localVenue } from '@underlocal/contracts/fynway';
import { multiCity, selectedCity } from '../city';
import { allMatches, CatalogueChanged } from '@underlocal/contracts/discovery';
import {
  selectedDishes,
  menuChoice,
  menuKeys,
  type Category,
} from './searchChoices';
import type { Filters } from './Controls';
import { useState, useEffect, useRef } from 'react';
import {
  distance,
  nextKyivDay,
  searchesMenu,
  ingredientKeys,
  matchesFeatures,
  limits,
  results,
  categoriesResponse,
  menuResponse,
  type Results,
} from '@underlocal/contracts/fynway';

export async function read<T>(
  path: string,
  schema: { parse: (value: unknown) => T },
  signal: AbortSignal,
  body?: unknown,
) {
  const response = await fetch('/api/' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    cache: 'no-store',
    credentials: 'omit',
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) throw new Error(String(response.status));
  return schema.parse(await response.json());
}
export function useCategories() {
  const [attempt, retry] = useState(0);
  const [catalog, set] = useState<ReturnType<
    typeof categoriesResponse.parse
  > | null>();
  useEffect(() => {
    const abort = new AbortController();
    set(undefined);
    void read('categories', categoriesResponse, abort.signal)
      .then(set)
      .catch(() => {
        if (!abort.signal.aborted) set(null);
      });
    return () => abort.abort();
  }, [attempt]);
  return { catalog, retry: () => retry((n) => n + 1) };
}
// Both browse and discovery use this one query and the same refinements.
export async function fetchCatalogue(
  filters: Filters,
  signal: AbortSignal,
  collectAll: boolean,
  menuIndex = { version: '', keys: new Map<string, Category[]>() },
  previous?: Results,
  onChanged?: () => void,
): Promise<Results> {
  const {
    averageBillMinMinor: floor,
    picks,
    minRating,
    cityListings,
    ...server
  } = filters;
  const ceiling = server.averageBillMaxMinor;
  const extended = ceiling !== null && ceiling > limits.averageBillMaxMinor.max;
  if (extended) server.averageBillMaxMinor = null;
  const byDish = searchesMenu(filters);
  if (byDish)
    server.dishCategories = picks?.length
      ? picks
      : filters.category
        ? [filters.category]
        : undefined;
  const dishes = byDish ? [] : (picks?.filter(menuChoice) ?? []);
  const checkCategory =
    !byDish &&
    !!(picks?.length || filters.category) &&
    filters.include?.some((k) => ingredientKeys.has(k));
  // The API accepts 250 m increments. Request the enclosing ring, then
  // refine the complete result before rounding for display. Beyond the
  // API's last ring, fetch all pages with an origin and no radius.
  const exact = filters.origin ? filters.radiusMeters : null;
  const { min, step } = limits.radiusMeters;
  const outer =
    exact && exact <= limits.radiusMeters.max
      ? Math.max(min, Math.ceil(exact / step) * step)
      : null;
  const local =
    !!cityListings ||
    !!minRating ||
    exact !== outer ||
    checkCategory ||
    collectAll ||
    extended ||
    !!floor ||
    dishes.length > 0 ||
    (picks?.length ?? 0) > 1;
  const params = {
    ...server,
    ...(multiCity ? { cityId: selectedCity.id } : {}),
    radiusMeters: outer,
    pageSize: local ? 50 : 32,
  };
  const path = dishes.length ? 'places/search?menuChoices=1' : 'places/search';
  let next = await read(path, results, signal, {
    ...params,
    page: (previous?.meta.page ?? 0) + 1,
  });
  signal.throwIfAborted();
  if (previous && previous.meta.catalogVersion !== next.meta.catalogVersion) {
    onChanged?.();
    previous = undefined;
    next = await read(path, results, signal, {
      ...params,
      page: 1,
    });
  }
  // Refine multiple categories and extended budget bounds locally. Complete the
  // search before displaying counts, including a possible empty result.
  if (local) {
    const version = next.meta.catalogVersion;
    const matches = await allMatches(next, (page) =>
      read(path, results, signal, { ...params, page }),
    );
    const withinBudget = matches.filter(
      (p) =>
        (!cityListings || !!localVenue(p.id)) &&
        (!minRating || (p.rating?.average ?? 0) >= minRating) &&
        (exact === outer ||
          (exact !== null &&
            filters.origin !== null &&
            distance(filters.origin, p.point) <= exact)) &&
        (!extended ||
          (p.averageBillMinor !== null && p.averageBillMinor <= ceiling)) &&
        (!floor ||
          (p.averageBillMinor !== null && p.averageBillMinor >= floor)),
    );
    const matchesCategory = (p: Results['data'][number]) =>
      !picks?.length || picks.some((key) => p.categoryKeys.includes(key));
    // Only inspect published text menus when a dish was requested.
    // Cache matching keys, never location or menu contents.
    if (menuIndex.version !== version) {
      menuIndex.version = version;
      menuIndex.keys = new Map();
    }
    const index = menuIndex.keys;
    if (dishes.length) {
      // Current servers classify all published menu titles in one search.
      // Older previews can still answer using the individual menu endpoint.
      for (const p of withinBudget)
        if (p.menuChoices) index.set(p.id, p.menuChoices);
      const pending = withinBudget.filter(
        (p) =>
          !matchesCategory(p) &&
          p.menuKind === 'structured' &&
          !index.has(p.id),
      );
      for (let from = 0; from < pending.length; from += 4) {
        await Promise.all(
          pending.slice(from, from + 4).map(async (p) => {
            const { data } = await read(
              'places/' + p.id + '/menu',
              menuResponse,
              signal,
            );
            if (data.placeId !== p.id) throw Error('Menu mismatch');
            if (!signal.aborted) index.set(p.id, menuKeys(data));
          }),
        );
        signal.throwIfAborted();
      }
    }
    const filtered = withinBudget.filter(
      (p) =>
        (byDish ||
          matchesCategory(p) ||
          dishes.some((key) => index.get(p.id)?.includes(key))) &&
        (!checkCategory ||
          matchesFeatures(
            p.features,
            filters,
            selectedDishes(p.dishFeatures, filters),
          )),
    );
    next = {
      data: filtered,
      meta: {
        ...next.meta,
        hasMore: false,
        page: 1,
        total: filtered.length,
      },
    };
  }
  signal.throwIfAborted();
  return {
    ...next,
    data: [
      ...new Map(
        [...(previous?.data ?? []), ...next.data].map((p) => [p.id, p]),
      ).values(),
    ],
  };
}
export function useCatalogue(
  filters: Filters,
  enabled: boolean,
  collectAll = false,
) {
  const [data, set] = useState<Results>();
  const [issue, error] = useState(false);
  const [loading, busy] = useState(false);
  const [changed, notice] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const menuIndex = useRef({
    version: '',
    keys: new Map<string, Category[]>(),
  });
  const last = useRef(filters);
  const previousScope = useRef<boolean | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  async function load(previous?: Results) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    if (!previous) set(undefined);
    error(false);
    busy(true);
    try {
      const next = await fetchCatalogue(
        filters,
        signal,
        collectAll,
        menuIndex.current,
        previous,
        () => {
          notice(true);
          set(undefined);
        },
      );
      if (!signal.aborted) set(next);
    } catch (cause) {
      if (!signal.aborted) {
        if (cause instanceof CatalogueChanged) notice(true);
        error(true);
      }
    } finally {
      if (!signal.aborted) busy(false);
    }
  }
  useEffect(() => {
    if (!enabled) {
      previousScope.current = undefined;
      return;
    }
    const sortOnly =
      previousScope.current !== undefined &&
      previousScope.current !== collectAll &&
      last.current === filters;
    previousScope.current = collectAll;
    // A complete result can be reordered immediately, even if the connection just dropped.
    if (sortOnly && data && !data.meta.hasMore && !loading && !issue)
      return () => abort.current?.abort();
    notice(false);
    const debounce =
      filters.q !== last.current.q ||
      filters.dishQuery !== last.current.dishQuery;
    last.current = filters;
    set(undefined);
    busy(true);
    error(false);
    timer.current = window.setTimeout(() => void load(), debounce ? 220 : 0);
    return () => {
      clearTimeout(timer.current);
      abort.current?.abort();
    };
  }, [filters, enabled, collectAll]);
  // Expired evidence may remove a hit from the result set. Refresh the
  // complete search at that boundary, including after a suspended tab wakes.
  useEffect(() => {
    if (
      !enabled ||
      !data ||
      (!filters.openAt && !filters.lateOpen && !searchesMenu(filters))
    )
      return;
    let deadline =
      filters.openAt || filters.lateOpen
        ? (nextKyivDay(Date.now()) ?? Infinity)
        : Infinity;
    for (const place of data.data)
      for (const hit of place.matchedDishes ?? []) {
        if (hit.declaration)
          deadline = Math.min(deadline, Date.parse(hit.declaration.expiresAt));
      }
    // Never poll repeatedly when a device clock is ahead of the server.
    if (!Number.isFinite(deadline) || deadline <= Date.now()) return;
    let timeout: number;
    function schedule() {
      clearTimeout(timeout);
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        void load();
        return;
      }
      timeout = window.setTimeout(
        schedule,
        Math.min(remaining + 1, 2147483647),
      );
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [data, enabled, filters]);
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => void load();
    window.addEventListener('fynway:reviews', refresh);
    return () => window.removeEventListener('fynway:reviews', refresh);
  }, [enabled, filters, collectAll]);
  return {
    data,
    issue,
    changed,
    loading,
    more: () => load(data),
    retry: () => {
      clearTimeout(timer.current);
      return load();
    },
    dismiss: () => notice(false),
  };
}
