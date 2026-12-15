import { useState, useEffect, useRef } from 'react';
import {
  results,
  categoriesResponse,
  type Filters,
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
      const params = {
        ...filters,
        radiusMeters: filters.origin ? filters.radiusMeters : null,
        pageSize: 20,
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
