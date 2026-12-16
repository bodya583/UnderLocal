import type { Filters } from './Controls';
import { useState, useEffect, useRef } from 'react';
import {
  limits,
  results,
  categoriesResponse,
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
export function useCatalogue(filters: Filters, enabled: boolean) {
  const [data, set] = useState<Results>();
  const [issue, error] = useState(false);
  const [loading, busy] = useState(false);
  const [changed, notice] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const last = useRef(filters);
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
      const { averageBillMinMinor: floor, picks, ...server } = filters;
      const ceiling = server.averageBillMaxMinor;
      const extended =
        ceiling !== null && ceiling > limits.averageBillMaxMinor.max;
      if (extended) server.averageBillMaxMinor = null;
      const local = extended || !!floor || (picks?.length ?? 0) > 1;
      const params = {
        ...server,
        radiusMeters: filters.origin ? filters.radiusMeters : null,
        pageSize: local ? 50 : 20,
      };
      let next = await read('places/search', results, signal, {
        ...params,
        page: (previous?.meta.page ?? 0) + 1,
      });
      if (signal.aborted) return;
      if (
        previous &&
        previous.meta.catalogVersion !== next.meta.catalogVersion
      ) {
        notice(true);
        set(undefined);
        previous = undefined;
        next = await read('places/search', results, signal, {
          ...params,
          page: 1,
        });
      }
      // Refine multiple categories and extended budget bounds locally. Complete the
      // search before displaying counts, including a possible empty result.
      if (local) {
        const matches = next.data.slice();
        const version = next.meta.catalogVersion;
        while (next.meta.hasMore) {
          next = await read('places/search', results, signal, {
            ...params,
            page: next.meta.page + 1,
          });
          if (signal.aborted) return;
          if (next.meta.catalogVersion !== version) {
            notice(true);
            throw Error('Updated catalogue');
          }
          matches.push(...next.data);
        }
        const filtered = matches.filter(
          (p) =>
            (!extended ||
              (p.averageBillMinor !== null && p.averageBillMinor <= ceiling)) &&
            (!floor ||
              (p.averageBillMinor !== null && p.averageBillMinor >= floor)) &&
            (!picks?.length ||
              picks.some((key) => p.categoryKeys.includes(key))),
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
      if (!signal.aborted)
        set({
          ...next,
          data: [
            ...new Map(
              [...(previous?.data ?? []), ...next.data].map((p) => [p.id, p]),
            ).values(),
          ],
        });
    } catch {
      if (!signal.aborted) error(true);
    } finally {
      if (!signal.aborted) busy(false);
    }
  }
  useEffect(() => {
    if (!enabled) return;
    notice(false);
    const debounce = filters.q !== last.current.q;
    last.current = filters;
    set(undefined);
    busy(true);
    error(false);
    timer.current = window.setTimeout(() => void load(), debounce ? 220 : 0);
    return () => {
      clearTimeout(timer.current);
      abort.current?.abort();
    };
  }, [filters, enabled]);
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
