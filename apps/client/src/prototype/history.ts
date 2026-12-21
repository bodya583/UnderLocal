import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { trailsEnabled } from '../trails';
import { selectedCity, scopedUrl } from '../city';
export type Screen =
  | 'trails'
  | 'chooseCity'
  | 'notices'
  | 'surprise'
  | 'pick'
  | 'comparison'
  | 'settings'
  | 'saved'
  | 'home'
  | 'results'
  | 'filters'
  | 'origin'
  | 'lab'
  | 'group'
  | 'preview'
  | 'detail'
  | 'menu';
export type Target = { item: string; revision: string };
import { countersEnabled } from './counterLabels';
import { calendarEnabled } from '../calendarLabels';
import { amenitiesEnabled, showClassic } from '../amenityLabels';
import { parseAmenities, amenityQuery } from '@underlocal/contracts/fynway';
type Frame = {
  target?: Target;
  screen: Screen;
  id?: string;
  focus?: HTMLElement;
  offset?: number;
  panelOffset?: number;
  action?: string;
};
const frameId = () => crypto.randomUUID?.() ?? String(Date.now());
import { parseRoute, serializeRoute, uuid } from '@underlocal/contracts/fynway';

import { maxBill, withPicks, type Filters } from './Controls';
import { searchChoices } from './searchChoices';
import { limits, features } from '@underlocal/contracts/fynway';
const once = 'fynway.quick.shown';
function resume() {
  try {
    return sessionStorage.getItem(once) === '1';
  } catch {
    return false;
  }
}
export const reviewAnchor = location.hash;
export const inviteCode =
  location.pathname === '/saved' && /^#join=[a-f0-9]{48}$/.test(location.hash)
    ? location.hash.slice(6)
    : '';
const params = new URLSearchParams(
  location.pathname === '/explore' ? location.search : '',
);
import { reviewsEnabled } from '../reviewsEnabled';
const rawRating = params.get('rating');
const minRating =
  reviewsEnabled &&
  params.getAll('rating').length === 1 &&
  ['3.5', '4', '4.5'].includes(rawRating ?? '')
    ? Number(rawRating)
    : undefined;
params.delete('rating');
const startTrail =
  trailsEnabled &&
  selectedCity.id === 'zhytomyr' &&
  params.get('trails') === '1';
if (startTrail) params.delete('trails');
const { step, max } = limits.averageBillMaxMinor;
function amount(key: string) {
  const raw = params.get(key);
  if (raw === null || params.getAll(key).length !== 1 || !/^\d+$/.test(raw))
    return null;
  const v = Number(raw);
  return v >= step && v <= maxBill && v % step === 0 ? v : null;
}
const upper = amount('averageBillMaxMinor');
if (upper && upper > max) params.delete('averageBillMaxMinor');
const meters = params.get('radiusMeters');
const precise =
  meters &&
  /^\d+$/.test(meters) &&
  params.getAll('radiusMeters').length === 1 &&
  +meters >= 10 &&
  Number.isSafeInteger(+meters) &&
  +meters % 10 === 0
    ? +meters
    : null;
if (precise) params.delete('radiusMeters');
const cityListings =
  params.get('local') === '1' &&
  document.querySelector('meta[name=fynway-city-listings]')
    ? true
    : undefined;
params.delete('local');
const openFilters = params.get('filters') === '1';
params.delete('filters');
const time = params.get('openAt');
const openAt =
  calendarEnabled &&
  time &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) &&
  params.getAll('openAt').length === 1 &&
  !params.has('lateOpen')
    ? time
    : undefined;
params.delete('openAt');
const parsed = parseRoute(params.toString());
if (time !== null && !openAt) parsed.invalid.push('openAt');
if (rawRating !== null && !minRating) parsed.invalid.push('rating');
if (precise) {
  parsed.filters.radiusMeters = precise;
  parsed.pending = true;
}
function featureList(key: string) {
  if (!params.has(key)) return [];
  const list = features.safeParse(params.get(key)?.split(','));
  if (list.success && params.getAll(key).length === 1) return list.data;
  parsed.invalid.push(key);
  return [];
}
const { value: amenities, invalid: oldKey } = parseAmenities(
  params,
  amenitiesEnabled,
);
const stationFood =
  countersEnabled &&
  params.getAll('stationFood').length === 1 &&
  params.get('stationFood') === '1'
    ? true
    : undefined;
if (!stationFood && params.has('stationFood'))
  parsed.invalid.push('stationFood');
const lateOpen =
  calendarEnabled &&
  params.getAll('lateOpen').length === 1 &&
  params.get('lateOpen') === '1'
    ? true
    : undefined;
if (!lateOpen && params.has('lateOpen')) parsed.invalid.push('lateOpen');
const wants = featureList('include'),
  hides = featureList('exclude');
if (oldKey || [...wants, ...hides].some((k) => !showClassic(k)))
  parsed.invalid.push('amenities');
const include = wants.filter(showClassic);
const exclude = hides.filter((k) => showClassic(k) && !include.includes(k));
const floor = amount('averageBillMinMinor');
const validFloor = floor !== null && floor <= (upper ?? maxBill);
if (params.has('averageBillMinMinor') && !validFloor)
  parsed.invalid.push('averageBillMinMinor');
const keys = params
  .get('categories')
  ?.split(',')
  .map((k) => (k === 'espresso' ? 'coffee' : k));
const picks = searchChoices.map((c) => c.key).filter((k) => keys?.includes(k));
export const initial = {
  ...parsed,
  view: parsed.view,
  filters: {
    ...parsed.filters,
    q:
      new URLSearchParams(location.hash.slice(1)).get('recent')?.slice(0, 80) ??
      parsed.filters.q,
    amenities,
    cityListings,
    minRating,
    lateOpen,
    openAt,
    stationFood,
    include,
    exclude,
    averageBillMaxMinor: upper,
    ...(picks.length ? withPicks(picks) : {}),
    averageBillMinMinor: validFloor ? floor : null,
  } as Filters,
};
import { favouritesEnabled, dismissNotice } from './favourites';
// Keep public IDs on this specific history entry. No location, filters or private data.
const savedComparison = history.state?.comparison;
const anchor = initial.selected;
const restoreComparison =
  anchor &&
  params.get('compare') === '1' &&
  !startTrail &&
  Array.isArray(savedComparison?.ids) &&
  savedComparison.ids[0] === anchor &&
  savedComparison.ids.every((id: unknown) => uuid.safeParse(id).success);
export const initialComparison = restoreComparison
  ? [...new Set<string>(savedComparison.ids)]
  : anchor
    ? [anchor]
    : [];
const entries: Frame[] = [{ screen: 'home' }];
if (favouritesEnabled && location.pathname === '/saved')
  entries.push({ screen: 'results' }, { screen: 'saved' });
if (
  location.pathname === '/explore' ||
  (location.pathname === '/' &&
    resume() &&
    new URLSearchParams(location.search).get('quick') !== '1')
) {
  entries.push({ screen: 'results' });
  if (openFilters && !initial.selected) entries.push({ screen: 'filters' });
  else if (startTrail) entries.push({ screen: 'trails' });
  else if (initial.selected)
    entries.push({ screen: 'preview', id: initial.selected });
  if (!startTrail && initial.selected && params.get('compare') === '1') {
    entries.push({ screen: 'pick', id: initial.selected });
    if (
      restoreComparison &&
      savedComparison.review === true &&
      initialComparison.length > 1
    )
      entries.push({ screen: 'comparison', id: initial.selected });
  }
}
export function useScreens(
  filters: Filters,
  view: string,
  root = '/',
  comparison?: string[],
) {
  const stack = useRef<Frame[]>(entries);
  const [flow] = useState(frameId);
  const base = useRef(entries.length - 1);
  const [index, setIndex] = useState(base.current);
  const [, refresh] = useState(0);
  const current = stack.current[index];
  const restore = useRef(false);
  const returning = useRef(false);
  function leave(steps: number) {
    if (returning.current || steps < 1) return;
    if (index - steps < base.current) {
      if (index > base.current) {
        location.replace(scopedUrl(index === steps ? '/' : '/explore'));
        return;
      }
      base.current = index - steps;
      restore.current = true;
      setIndex(base.current);
      return;
    }
    returning.current = true;
    history.go(-steps);
  }
  useEffect(() => {
    try {
      sessionStorage.setItem(once, '1');
    } catch {
      /* Private browser sessions may block storage. */
    }
    const original = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    function pop(e: PopStateEvent) {
      const step = e.state?.step;
      returning.current = false;
      restore.current = true;
      setIndex(e.state?.flow === flow && stack.current[step] ? step : 0);
    }
    addEventListener('popstate', pop);
    return () => {
      removeEventListener('popstate', pop);
      history.scrollRestoration = original;
    };
  }, []);
  useLayoutEffect(() => {
    {
      const url =
        current.screen === 'saved'
          ? '/saved'
          : current.screen === 'menu' || current.screen === 'detail'
            ? '/places/' +
              current.id +
              (current.screen === 'menu'
                ? '/menu' +
                  (current.target
                    ? '?' + new URLSearchParams(current.target)
                    : '')
                : '')
            : stack.current[1]?.screen === 'results' && index > 0
              ? serializeRoute({
                  view: view === 'map' ? 'map' : 'list',
                  filters,
                  selected: ['preview', 'pick', 'comparison'].includes(
                    current.screen,
                  )
                    ? (current.id ?? null)
                    : null,
                }) +
                (['pick', 'comparison'].includes(current.screen)
                  ? '&compare=1'
                  : '') +
                (current.screen === 'trails' ? '&trails=1' : '') +
                amenityQuery(filters.amenities) +
                (filters.cityListings ? '&local=1' : '') +
                (filters.minRating ? '&rating=' + filters.minRating : '') +
                (filters.lateOpen
                  ? '&lateOpen=1'
                  : filters.openAt
                    ? '&openAt=' + encodeURIComponent(filters.openAt)
                    : '') +
                (filters.stationFood ? '&stationFood=1' : '') +
                (filters.include?.length
                  ? '&include=' + filters.include.join(',')
                  : '') +
                (filters.exclude?.length
                  ? '&exclude=' + filters.exclude.join(',')
                  : '') +
                (!filters.category && filters.picks?.length
                  ? '&categories=' + filters.picks?.join(',')
                  : '') +
                (filters.averageBillMinMinor
                  ? '&averageBillMinMinor=' + filters.averageBillMinMinor
                  : '')
              : root;
      history.replaceState(
        {
          step: index,
          flow,
          ...(comparison &&
          (current.screen === 'pick' || current.screen === 'comparison')
            ? {
                comparison: {
                  ids: comparison,
                  review: current.screen === 'comparison',
                },
              }
            : {}),
        },
        '',
        scopedUrl(url),
      );
    }
  }, [filters, index, view, current, root, comparison, flow]);
  useLayoutEffect(() => {
    if (favouritesEnabled) dismissNotice();
  }, [current]);
  useLayoutEffect(() => {
    const dialog = document.querySelector('dialog[open]');
    if (restore.current) {
      window.scrollTo(0, current.offset ?? 0);
      const body =
        dialog?.querySelector('.filter-content') ??
        dialog?.querySelector('.panel-body');
      if (body) body.scrollTop = current.panelOffset ?? 0;
      const action = current.action
        ? document.querySelector<HTMLElement>(
            '[data-return="' + CSS.escape(current.action) + '"]',
          )
        : null;
      const target = current.focus?.isConnected ? current.focus : action;
      if (current.action && !target) {
        const container = dialog ?? document.body;
        const expected = current.action;
        const observer = new MutationObserver(() => {
          const el = container.querySelector<HTMLElement>(
            '[data-return="' + CSS.escape(expected) + '"]',
          );
          if (el) {
            if (document.activeElement?.closest('.panel-bar, #screen-start'))
              el.focus({ preventScroll: true });
            observer.disconnect();
          }
        });
        observer.observe(container, { childList: true, subtree: true });
        setTimeout(() => observer.disconnect(), 3500);
      }
      (
        target ??
        dialog?.querySelector('button') ??
        document.getElementById('screen-start')
      )?.focus({ preventScroll: true });
    } else if (!dialog) {
      window.scrollTo(0, 0);
      document.getElementById('screen-start')?.focus({ preventScroll: true });
    }
    restore.current = false;
  }, [current]);
  const open = useCallback(
    (screen: Screen, id?: string, target?: Target) => {
      if (stack.current[index] !== current || history.state?.step !== index)
        return;
      current.offset = scrollY;
      current.panelOffset =
        document.querySelector('dialog[open] .filter-content')?.scrollTop ??
        document.querySelector('dialog[open] .panel-body')?.scrollTop;
      if (document.activeElement instanceof HTMLElement) {
        current.focus = document.activeElement;
        current.action = current.focus.dataset.return;
      }
      const frame = { screen, id, target };
      if (
        (current.screen === 'preview' || current.screen === 'group') &&
        screen === 'preview'
      ) {
        stack.current[index] = frame;
        refresh((x) => x + 1);
        return;
      }
      stack.current.splice(index + 1, Infinity, frame);
      history.pushState({ step: index + 1, flow }, '');
      setIndex(index + 1);
    },
    [index, current, flow],
  );
  return {
    current,
    open,
    back: () => leave(1),
    close: () =>
      leave(index - (stack.current[1]?.screen === 'results' ? 1 : 0)),
    home: () => leave(index),
    frames: stack.current.slice(0, index + 1),
  };
}
