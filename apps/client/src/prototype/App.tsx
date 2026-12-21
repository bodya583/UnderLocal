import { useQuickPreferences, remember, personalFilters } from './personal';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Footprints,
  Bell,
  Settings,
  Info,
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  MapPin,
  Map as MapIcon,
  Store,
  LocateFixed,
  List,
  X,
  SearchX,
  CloudOff,
  RefreshCw,
  ArrowRight,
  RotateCcw,
  MapPinOff,
} from 'lucide-react';
import { trailsEnabled, trailTitle, type TrailMemory } from '../trails';
import { promotionsEnabled } from '../promotion';
import { Promotion } from './Promotion';
import {
  discoveryEnabled,
  drawCopy,
  Surprise,
  SurpriseButton,
  useSurprise,
} from './Surprise';
import { mapSources } from './mapSources';
import { useLocationRequest, PointPicker } from './PointPicker';
import { Saved, SavedFeedback, SavedLink } from './Saved';
import { useTitle } from '../Shell';
import type { PlaceSummary } from '@underlocal/contracts/fynway';
import { useHandoff } from './Motion';
import { Brand } from '../Brand';
import { FoodRain } from './FoodRain';
import {
  blank,
  chosen,
  withPicks,
  Choices,
  budgetText,
  type Filters,
} from './Controls';
import { QuickSearch } from './QuickSearch';
import { searchChoices } from './searchChoices';
import { LanguageSetting, useCopy } from './locale';

import { Panel } from './Panels';
import { staffPortals } from '../Suggestions';
import { Report } from './Report';
import { ComparePlaces } from './ComparePlaces';
import { Reel, Rows, Loading, SortingMenu } from './Results';
import { useCatalogue, useCategories } from './catalogue';
import { ordered, type Sort, type Order } from './guide';
import { initial, initialComparison, useScreens } from './history';
import './style.css';
import './map.css';
import './panels.css';
import './welcome.css';
import './explore.css';
import './liquid.css';
import './glass.css';
import { FilterSheet, Tags, featureCount } from './FilterSheet';
import { noticesOffered, useNotices } from '../notices';
import { Install } from '../offline/Controls';
import { MapSettings, useMapSettings } from './MapSettings';
import './discovery.css';
import './mobile.css';
import { dishesEnabled, dishLabels } from '../dishLabels';
import { SearchScope } from './DishFilters';
import { searchesMenu } from '@underlocal/contracts/fynway';
import './dishes.css';
import { multiCity, selectedCity } from '../city';
import { CityPicker } from './CityPicker';
import { ActivityChoice } from '../activity';
import { GuestBar } from './GuestProfile';

function UnavailableRecord({ id }: { id: string }) {
  const { lang, t } = useCopy();
  return (
    <div className="message" role="alert">
      <p>
        {lang === 'uk'
          ? 'Не вдалося відкрити картку закладу.'
          : 'Could not load the place card.'}
      </p>
      <a className="primary" href={'/places/' + id}>
        {t.details}
      </a>
    </div>
  );
}
// The menu, opening hours, reviews and directions can wait for the first visit.
const RecordView = lazy(() =>
  import('./Record').then(
    ({ RecordView }) => ({ default: RecordView }),
    () => ({ default: UnavailableRecord }),
  ),
);
const VectorMap = lazy(() => import('./VectorMap'));
const Trails = lazy(() => import('./Trails'));
const Notices = lazy(() => import('./Notices'));
const PointMap = lazy(() => import('./PointMap'));
const compact = matchMedia('(max-width: 820px)');
const original: Order = { field: 'standard', descending: false };
export default function Discovery() {
  const copy = useCopy();
  const { t, count, length, lang } = copy;
  const cityName = selectedCity.names[lang];
  const cityLabel = lang === 'uk' ? 'Місто' : 'City';
  const changeCity = lang === 'uk' ? 'Змінити місто' : 'Change city';

  const [draft, setDraft] = useState<Filters>(initial.filters);
  const [applied, setApplied] = useState<Filters>(initial.filters);
  const [inMenu, setMenuSearch] = useState(false);
  const dish = inMenu && dishesEnabled;
  const query = dish ? (applied.dishQuery ?? '') : applied.q;
  const gps = useLocationRequest((origin) => {
    setDraft((d) => ({ ...d, origin }));
    setApplied((a) => ({ ...a, origin }));
  });
  const [mobile, setMobile] = useState(compact.matches);
  const [mapStyle, changeMapStyle] = useMapSettings();
  const [view, setView] = useState<'map' | 'list'>(() => initial.view);
  const [comparison, compare] = useState(initialComparison);
  const { current, open, back, frames, close, home } = useScreens(
    applied,
    view,
    '/',
    comparison,
  );
  const [invalid, dismiss] = useState(!!initial.invalid.length);
  const paused = !!applied.radiusMeters && !applied.origin;
  useEffect(() => {
    const resize = () => {
      setMobile(compact.matches);
    };
    compact.addEventListener('change', resize);
    return () => compact.removeEventListener('change', resize);
  }, []);
  const [order, setOrder] = useState<Order>(original);
  const [hover, highlight] = useState('');
  const [spot, setSpot] = useState('');
  const [pickOnMap, picking] = useState(false);
  const cancelRetry = useRef<(() => void) | undefined>(undefined);
  const [pickerFailed, failPicker] = useState(false);
  useEffect(() => {
    if (current.screen !== 'origin') {
      cancelRetry.current?.();
      cancelRetry.current = undefined;
      picking(false);
      failPicker(false);
    }
  }, [current.screen]);

  const input = useRef<HTMLInputElement>(null);
  const screen = current.screen;
  const preferred = useQuickPreferences(screen === 'home');
  const prefetched = useRef('');
  useEffect(() => {
    if (!preferred || prefetched.current === preferred.name) return;
    prefetched.current = preferred.name;
    setDraft((old) =>
      old.averageBillMinMinor != null || old.averageBillMaxMinor != null
        ? old
        : {
            ...old,
            averageBillMinMinor:
              Math.min(preferred.filters.averageBillMinMinor ?? 0, 500000) ||
              null,
            averageBillMaxMinor:
              preferred.filters.averageBillMaxMinor != null &&
              preferred.filters.averageBillMaxMinor > 500000
                ? null
                : (preferred.filters.averageBillMaxMinor ?? null),
          },
    );
  }, [preferred]);
  useEffect(() => {
    if (screen !== 'results' || !query.trim() || dish) return;
    const timer = window.setTimeout(() => void remember({ query }), 1400);
    return () => window.clearTimeout(timer);
  }, [screen, query, dish]);
  const notifications = useNotices(lang, screen === 'notices');
  const hasTrails = trailsEnabled && selectedCity.id === 'zhytomyr';
  const [trailMemory] = useState<TrailMemory>(() => ({
    visited: new Map(),
    map: false,
  }));
  const fromTrail = frames.some((f) => f.screen === 'trails');
  const fromSaved = frames.some((f) => f.screen === 'saved');
  const results = frames.some((f) => f.screen === 'results');
  const take = useHandoff(screen);
  const [reveal, revealNow] = useState(false);
  useEffect(() => {
    if (!reveal) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    function stop() {
      revealNow(false);
    }
    if (!results || screen !== 'results' || motion.matches) {
      stop();
      return;
    }
    const timer = setTimeout(stop, 425);
    motion.addEventListener('change', stop);
    window.addEventListener('resize', stop);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener('change', stop);
      window.removeEventListener('resize', stop);
    };
  }, [screen, reveal, results]);
  const editing = frames.some((f) => f.screen === 'filters');
  useEffect(() => {
    if (screen === 'results') setDraft(applied);
  }, [screen, applied]);
  const { catalog, retry: retryCats } = useCategories();
  // The default order is paginated on the server. For a local sort we need one complete snapshot.
  const live = useCatalogue(
    applied,
    results,
    view === 'map' || order.field !== 'standard',
  );
  const [mapFailed, flagMap] = useState(false);
  const [groupIds, setGroup] = useState<string[]>([]);
  const busy = live.loading && !live.data;
  const failed = live.issue && !live.data;
  const places = useMemo(
    () => ordered(live.data?.data ?? [], order, lang),
    [live.data, order, lang],
  );
  const matchCount = live.data?.meta.total ?? places.length;
  const comparing = frames.some((f) => f.screen === 'pick');
  const scope = useMemo(
    () => ({ ...blank, origin: applied.origin }),
    [applied.origin],
  );
  const all = useCatalogue(scope, comparing, true);
  const fromDraw =
    discoveryEnabled && frames.some((f) => f.screen === 'surprise');
  const draw = useSurprise(
    applied,
    fromDraw && !paused,
    (id) => open('detail', id),
    live.retry,
  );
  const selected =
    fromDraw && !comparing
      ? draw.result?.choices.find((c) => c.place.id === current.id)?.place
      : (comparing ? all.data?.data : places)?.find((p) => p.id === current.id);
  const drawButton =
    discoveryEnabled && !paused ? (
      <SurpriseButton start={() => open('surprise')} />
    ) : null;
  const long = false;
  const hiddenPlace = dish && !!applied.q.trim();
  const limited =
    Number(hiddenPlace) +
    Number(!!(applied.averageBillMinMinor || applied.averageBillMaxMinor)) +
    Number(!!applied.radiusMeters) +
    featureCount(applied);
  const active = selected?.id || hover || spot;
  const mapVisible = view === 'map' || (!mobile && view === 'list');
  const keys = chosen(applied);
  const filterCount = limited + Number(!!keys.length);
  const pending = !!draft.radiusMeters && !draft.origin;

  useEffect(() => {
    if (screen !== 'results') return;
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || document.querySelector('.fy-report[open]'))
        return;
      if (
        ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') ||
        (e.key === '/' && e.target !== input.current)
      ) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
      if (
        e.key === 'Escape' &&
        e.target === input.current &&
        !input.current?.value
      )
        input.current?.blur();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [screen]);
  function sort(field: Sort) {
    setOrder({
      field,
      descending:
        field !== 'standard' &&
        (order.field === field
          ? !order.descending
          : field === 'byRating' || field === 'byPopularity'),
    });
  }
  function apply(changes: Partial<Filters>) {
    const next = { ...applied, ...changes };
    setApplied(next);
    setDraft(next);
    if (!next.origin && order.field === 'byRange') setOrder(original);
    highlight('');
    setSpot('');
  }
  function update(changes: Partial<Filters>) {
    setDraft((d) => ({ ...d, ...changes }));
  }
  const start = useCallback(
    (screen: 'filters' | 'origin') => {
      setDraft(applied);
      open(screen);
    },
    [applied, open],
  );
  function show(value: Filters) {
    value = {
      ...value,
      include: [],
      exclude: [],
      dishQuery: undefined,
      dishRequirements: undefined,
      amenities: undefined,
      cityListings: undefined,
      minRating: undefined,
      lateOpen: undefined,
      openAt: undefined,
      stationFood: undefined,
      itemPriceMaxMinor: undefined,
      ...personalFilters(preferred?.filters),
    };
    if (dishesEnabled) {
      value.q = '';
      setMenuSearch(false);
    }
    if (value.radiusMeters && !value.origin) {
      open('origin');
      return;
    }
    setView('map');
    setOrder(original);
    apply(value);
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches) revealNow(true);
    open('results');
  }
  function locate(origin: Filters['origin']) {
    gps.cancel();
    const change = origin ? { origin } : { origin: null, radiusMeters: null };
    if (!results || editing) update(change);
    else apply(change);
    back();
  }
  const select = useCallback(
    (p: PlaceSummary) => {
      take(
        '[data-place="' + p.id + '"]:focus .photo, .reel button:focus .photo',
        'dialog[open] .preview .photo',
      );
      open('preview', p.id);
    },
    [take, open],
  );
  const expandPlace = useCallback(
    (p: PlaceSummary) => open('detail', p.id),
    [open],
  );
  const focusSpot = useCallback((id: string) => {
    highlight('');
    setSpot(id);
  }, []);
  function reset() {
    setMenuSearch(false);
    apply(blank);
    setOrder(original);
  }
  const listing = { places, select, long, active };
  const sorting = { order, sort, origin: !!applied.origin };
  const point = useCallback(() => start('origin'), [start]);
  const message = busy || failed || places.length === 0;
  const awaitingPlaces =
    !failed &&
    !busy &&
    live.data?.meta.mode === 'live' &&
    matchCount === 0 &&
    !filterCount &&
    !query.trim() &&
    !searchesMenu(applied);
  const listOnly = mobile && view === 'list';
  // Keep an initialized map alive across list visits and filtering. On a
  // direct list visit there is no reason to load WebGL until the map opens.
  const [mapMounted, retainMap] = useState(false);
  // A direct Saved visit can lose its connection while the sheet is open.
  // Defer the map chunk until it is actually needed.
  const showMap =
    (!fromSaved || mapMounted) && mapVisible && (view !== 'map' || !message);
  useEffect(() => {
    if (showMap && results) retainMap(true);
  }, [showMap, results]);
  const tabs = (
    <nav
      className="view-switch glass-rail"
      data-view={fromSaved ? 'saved' : view}
      aria-label={t.view}
    >
      {(['map', 'list'] as const).map((mode) => {
        const Icon = mode === 'map' ? MapIcon : List;
        const resetFocus = mode === 'map' && view === 'map' && !!spot;
        const label =
          mode === 'list' ? t.placesLabel : resetFocus ? t.center : t.map;
        return (
          <button
            key={mode}
            aria-label={label}
            title={label}
            aria-pressed={!fromSaved && view === mode}
            className={'tab-' + mode}
            onClick={() => {
              if (resetFocus) {
                setSpot('');
                highlight('');
              }
              setView(mode);
            }}
          >
            <Icon />
            <span>{mode === 'list' ? t.placesLabel : t.map}</span>
          </button>
        );
      })}
      <SavedLink show={() => open('saved')} />
    </nav>
  );
  const noticeTitle = lang === 'uk' ? 'Сповіщення' : 'Notifications';
  const title = {
    trails: trailTitle[lang],
    chooseCity: cityLabel,
    surprise: drawCopy[lang].title,
    pick: lang === 'uk' ? 'Вибір закладів' : 'Choose places',
    comparison: lang === 'uk' ? 'Порівняння' : 'Comparison',
    home: '',
    results: '',
    lab: t.lab,
    origin: t.location,
    filters: t.filters,
    preview: t.place,
    detail: t.moreInfo,
    menu: t.menu,
    group: t.nearbyGroup,
    saved: t.saved,
    settings: t.settings,
    notices: noticeTitle,
  }[screen];
  useTitle(title || (results ? t.title : t.home));
  return (
    <main
      className={
        'fyn ' +
        (results
          ? 'explore view-' +
            view +
            (mapVisible ? ' with-map' : '') +
            (message ? ' no-results' : '')
          : 'welcome')
      }
    >
      {!results && <FoodRain />}
      {results ? (
        <header className="floating-bar">
          {view === 'map' && (
            <h1 tabIndex={-1} id="screen-start" className="map-heading">
              {t.map} · {cityName}
            </h1>
          )}
          <button
            className={listOnly ? 'return-map tab-map' : 'go-home'}
            aria-label={listOnly ? t.map : t.quick}
            title={listOnly ? t.map : t.quick}
            onClick={listOnly ? () => setView('map') : home}
          >
            {listOnly ? <MapIcon /> : <Brand variant="mark" />}
          </button>
          <div className="search">
            {dishesEnabled ? (
              <SearchScope
                dish={dish}
                change={(v) => {
                  setMenuSearch(v);
                  input.current?.focus();
                }}
              />
            ) : (
              <Search />
            )}
            <input
              ref={input}
              type="search"
              aria-label={dish ? dishLabels[lang].name : t.search}
              placeholder={
                dish
                  ? dishLabels[lang].name
                  : mobile || view === 'list'
                    ? t.shortSearch
                    : t.search
              }
              maxLength={80}
              onKeyDown={(e) => {
                if (e.key === 'Enter') live.retry();
              }}
              value={query}
              onChange={(e) =>
                apply(
                  dish ? { dishQuery: e.target.value } : { q: e.target.value },
                )
              }
            />
            {query ? (
              <button
                aria-label={
                  t.reset + ' · ' + (dish ? dishLabels[lang].name : t.query)
                }
                onClick={() => {
                  apply(dish ? { dishQuery: undefined } : { q: '' });
                  input.current?.focus();
                }}
              >
                <X />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
            <button
              className="map-filters"
              aria-label={t.filters}
              title={t.filters}
              onClick={() => start('filters')}
            >
              <SlidersHorizontal />
              {filterCount > 0 && <b>{filterCount}</b>}
            </button>
          </div>

          <button
            className="open-settings"
            onClick={() => {
              setDraft(applied);
              open('settings');
            }}
            aria-label={t.settings}
            title={t.settings}
          >
            <Settings />
          </button>
        </header>
      ) : (
        <header className="welcome-head">
          <Brand variant="white" />
          <button
            className="city-choice"
            onClick={() => open(multiCity ? 'chooseCity' : 'origin')}
          >
            <MapPin />
            {cityName}
          </button>
        </header>
      )}
      {catalog === null && (
        <button className="invalid-filters" onClick={retryCats}>
          {t.dataFail} · {t.retry}
        </button>
      )}
      {live.changed && (
        <button className="invalid-filters" onClick={live.dismiss}>
          {t.changed}
          <X />
        </button>
      )}
      {results && invalid && (
        <button className="invalid-filters" onClick={() => dismiss(false)}>
          {t.badFilter}
          <X />
        </button>
      )}
      {results && paused && (
        <button className="pending-point" onClick={point}>
          {t.inactive}
        </button>
      )}
      {!results ? (
        <QuickSearch
          value={draft}
          update={update}
          show={show}
          point={() => open('origin')}
          available={catalog?.data.map((c) => c.key)}
        />
      ) : (
        <div className="layout">
          <section
            className="catalog"
            inert={view === 'map' && !message}
            aria-hidden={view === 'map' && !message}
          >
            <div className="tools">
              <div className="headline">
                <h1
                  className="catalog-title"
                  id={view !== 'map' ? 'screen-start' : undefined}
                  tabIndex={-1}
                >
                  {multiCity ? (
                    <button
                      className="city-list"
                      onClick={() => open('chooseCity')}
                      aria-label={changeCity + ' · ' + cityName}
                    >
                      <MapPin aria-hidden="true" />
                      {cityName}
                    </button>
                  ) : (
                    <span className="catalog-location">
                      <MapPin aria-hidden="true" />
                      {cityName}
                    </span>
                  )}
                </h1>
                {hasTrails && (view === 'list' || message) && (
                  <button
                    type="button"
                    className="trail-launch"
                    data-return="trails"
                    aria-label={lang === 'uk' ? 'Маршрути' : trailTitle[lang]}
                    title={trailTitle[lang]}
                    onClick={() => open('trails')}
                  >
                    <Footprints aria-hidden="true" />
                    <span>{lang === 'uk' ? 'Маршрути' : 'Food trails'}</span>
                  </button>
                )}
                {(view === 'list' || message) && drawButton}
                {!mobile && view === 'list' && (
                  <button
                    className="icon"
                    aria-label={t.close}
                    onClick={() => setView('map')}
                  >
                    <X />
                  </button>
                )}
              </div>
              <Choices
                available={catalog?.data.map((c) => c.key)}
                value={applied}
                update={apply}
              />
              {limited > 0 && (
                <div className="limits">
                  <Tags value={applied} update={apply} showPlace={dish} />
                  {(!!applied.averageBillMinMinor ||
                    applied.averageBillMaxMinor !== null) && (
                    <button
                      onClick={() =>
                        apply({
                          averageBillMinMinor: null,
                          averageBillMaxMinor: null,
                        })
                      }
                    >
                      {budgetText(applied, copy)}
                      <X />
                    </button>
                  )}
                  {applied.radiusMeters !== null && (
                    <button onClick={() => apply({ radiusMeters: null })}>
                      {length(applied.radiusMeters)}
                      <X />
                    </button>
                  )}
                </div>
              )}
              <div className="summary">
                <span aria-live="polite">
                  <span key={busy ? 'busy' : failed ? 'fail' : matchCount}>
                    {busy ? t.loading : failed ? t.error : count(matchCount)}
                  </span>
                </span>
                <SortingMenu {...sorting} />
              </div>
            </div>
            <div
              className="scroller"
              key={
                view +
                '-' +
                [
                  applied.q,
                  applied.dishQuery,
                  applied.dishRequirements?.join(','),
                  applied.itemPriceMaxMinor,
                  keys.join(','),
                  JSON.stringify(applied.amenities),
                  applied.lateOpen,
                  applied.openAt,
                  applied.stationFood,
                  applied.minRating,
                  applied.include?.join(','),
                  applied.exclude?.join(','),
                  applied.averageBillMinMinor,
                  applied.averageBillMaxMinor,
                  applied.radiusMeters,
                  !!applied.origin,
                ].join('-')
              }
              aria-busy={busy}
            >
              {busy ? (
                <Loading />
              ) : message ? (
                <div className="message">
                  {failed ? <CloudOff /> : <SearchX />}
                  <h3>
                    {failed
                      ? t.failed
                      : awaitingPlaces
                        ? cityName
                        : multiCity
                          ? cityName + ' · ' + t.none
                          : t.none}
                  </h3>
                  <p>
                    {failed
                      ? !navigator.onLine
                        ? t.offlineNet
                        : t.retryInfo
                      : searchesMenu(applied)
                        ? dishLabels[lang].noResults
                        : awaitingPlaces ||
                            (multiCity && !filterCount && !query)
                          ? lang === 'uk'
                            ? 'У цьому місті поки немає опублікованих закладів.'
                            : 'No places have been published in this city yet.'
                          : t.lead}
                  </p>
                  {awaitingPlaces && (
                    <button className="primary" onClick={live.retry}>
                      <RefreshCw />
                      {lang === 'uk' ? 'Оновити список' : 'Refresh list'}
                    </button>
                  )}
                  {!failed && filterCount > 0 && (
                    <button
                      className="primary edit-criteria"
                      onClick={() => start('filters')}
                    >
                      <SlidersHorizontal />
                      {t.filters} · {filterCount}
                    </button>
                  )}
                  {!awaitingPlaces &&
                    (!multiCity || failed || !!query || filterCount > 0) && (
                      <button
                        className={
                          failed || !filterCount ? 'primary' : 'secondary'
                        }
                        onClick={
                          failed
                            ? () => {
                                live.retry();
                              }
                            : reset
                        }
                      >
                        {failed ? <RefreshCw /> : <RotateCcw />}
                        {failed ? t.retry : t.resetAll}
                      </button>
                    )}
                  {multiCity && (
                    <button
                      className={
                        (!failed && !query && !filterCount
                          ? 'primary'
                          : 'secondary') + ' city-empty'
                      }
                      onClick={() => open('chooseCity')}
                    >
                      <MapPin aria-hidden="true" />
                      {changeCity}
                    </button>
                  )}
                  {!failed &&
                    (!multiCity || selectedCity.id === 'zhytomyr') && (
                      <Report />
                    )}
                </div>
              ) : (
                <>
                  {promotionsEnabled &&
                    view === 'list' &&
                    live.data &&
                    !live.loading &&
                    !live.issue && (
                      <Promotion
                        places={places}
                        catalogVersion={live.data.meta.catalogVersion}
                        open={open}
                      />
                    )}
                  {/* Map mode already renders every result in the reel. The
                      list has its own view and shares the same search data. */}
                  {view === 'list' && (
                    <Rows {...listing} highlight={highlight} />
                  )}
                </>
              )}
            </div>
          </section>
          {(showMap || mapMounted) && (
            <div
              className="mapbox"
              inert={!showMap}
              aria-hidden={!showMap}
              style={showMap ? undefined : { visibility: 'hidden' }}
            >
              {view === 'map' &&
                ((!message && !!drawButton) ||
                  keys.length > 0 ||
                  hiddenPlace ||
                  featureCount(applied) > 0) && (
                  <div className="selected-kinds">
                    {!message && drawButton}
                    <Tags value={applied} update={apply} showPlace={dish} />
                    {searchChoices
                      .filter((c) => keys.includes(c.key))
                      .map((c) => (
                        <button
                          key={c.key}
                          onClick={() =>
                            apply(withPicks(keys.filter((k) => k !== c.key)))
                          }
                          aria-label={t.remove + ' · ' + c.label[lang]}
                        >
                          {c.label[lang]}
                          <X />
                        </button>
                      ))}
                  </div>
                )}
              {view === 'map' && !message && !mapFailed && live.data && (
                <Reel
                  {...listing}
                  current={spot}
                  mode={live.data.meta.mode}
                  expand={expandPlace}
                  highlight={focusSpot}
                />
              )}
              {mapFailed ? (
                <div className="message">
                  <MapPinOff />
                  <h3>{t.mapFail}</h3>
                  <button className="primary" onClick={() => setView('list')}>
                    {t.list}
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      flagMap(false);
                    }}
                  >
                    <RefreshCw />
                    {t.retry}
                  </button>
                </div>
              ) : (
                <Suspense fallback={<Loading />}>
                  <VectorMap
                    preference={mapStyle}
                    places={places}
                    active={active}
                    focusPlace={spot}
                    drawer={view === 'list' && !mobile}
                    origin={applied.origin}
                    radius={applied.radiusMeters}
                    point={point}
                    highlight={highlight}
                    fail={() => flagMap(true)}
                    useCenter={(origin) => apply({ origin })}
                    choose={(group) => {
                      if (group.length === 1) setSpot(group[0].id);
                      setGroup(group.map((p) => p.id));
                      take('.marker button:focus span', 'dialog[open]');
                      open(group.length > 1 ? 'group' : 'preview', group[0].id);
                    }}
                  />
                </Suspense>
              )}
            </div>
          )}
          {!listOnly && tabs}
        </div>
      )}
      {results &&
        live.data &&
        (live.data.meta.hasMore || live.data.meta.page > 1) && (
          <div className="paging">
            <span>
              {places.length} / {live.data.meta.total}
            </span>
            {live.data.meta.hasMore && (
              <button disabled={live.loading} onClick={live.more}>
                {live.loading ? t.loading : live.issue ? t.retry : t.loadMore}
              </button>
            )}
          </div>
        )}
      {reveal && results && <div className="parting" aria-hidden="true" />}
      {(screen === 'home' || screen === 'results') && <SavedFeedback />}
      <Panel
        screen={screen}
        back={back}
        close={close}
        title={title}
        nested={
          fromSaved ? screen !== 'saved' : frames.length > (results ? 3 : 2)
        }
        expand={
          screen === 'preview' && selected
            ? () => open('detail', selected.id)
            : undefined
        }
      >
        {screen === 'trails' && hasTrails && (
          <Suspense fallback={<p role="status">{t.loading}</p>}>
            <Trails memory={trailMemory} preference={mapStyle} open={open} />
          </Suspense>
        )}
        {screen === 'surprise' && (
          <Surprise
            draw={draw}
            reset={() => {
              reset();
              back();
            }}
          />
        )}
        {(screen === 'pick' || screen === 'comparison') && current.id && (
          <ComparePlaces
            key={screen}
            anchor={current.id}
            data={all}
            ids={comparison}
            change={compare}
            review={screen === 'comparison'}
            point={point}
            mobile={mobile}
            origin={!!applied.origin}
            edit={back}
            submit={() => open('comparison', current.id)}
            details={(id) => open('detail', id)}
          />
        )}
        {screen === 'saved' && <Saved open={open} browse={back} />}
        {screen === 'notices' && noticesOffered && (
          <Suspense fallback={<p role="status">{t.loading}</p>}>
            <Notices state={notifications} />
          </Suspense>
        )}
        {multiCity && screen === 'chooseCity' && (
          <CityPicker
            results={results}
            review={
              !!(
                draft.origin ||
                draft.radiusMeters ||
                comparison.length ||
                spot
              )
            }
            cancel={back}
          />
        )}
        {screen === 'settings' && (
          <>
            <div className="preference-group">
              <LanguageSetting />
              {hasTrails && (
                <button
                  className="settings-row"
                  data-return="food-trails"
                  onClick={() => open('trails')}
                >
                  <Footprints />
                  <span>{trailTitle[lang]}</span>
                  <ArrowRight />
                </button>
              )}
              {multiCity && (
                <button
                  className="settings-row open-city"
                  data-return="city"
                  onClick={() => open('chooseCity')}
                >
                  <MapPin aria-hidden="true" />
                  <span>
                    {cityLabel}
                    <small>{cityName}</small>
                  </span>
                  <ArrowRight aria-hidden="true" />
                </button>
              )}
              <button className="settings-row" onClick={() => open('origin')}>
                <LocateFixed />
                <span>
                  {t.locationRow}
                  <small>{draft.origin ? t.chosen : cityName}</small>
                </span>
                <ArrowRight />
              </button>
              {noticesOffered && (
                <button
                  className="settings-row open-notices"
                  data-return="notices"
                  onClick={() => open('notices')}
                >
                  <Bell aria-hidden="true" />
                  <span>
                    {noticeTitle}
                    <small>
                      {notifications.device.status === 'active'
                        ? lang === 'uk'
                          ? 'Увімкнено на цьому пристрої'
                          : 'On for this device'
                        : lang === 'uk'
                          ? 'Оновлення каталогу'
                          : 'Catalogue updates'}
                    </small>
                  </span>
                  <ArrowRight aria-hidden="true" />
                </button>
              )}
            </div>
            <Install />
            <MapSettings value={mapStyle} change={changeMapStyle} />
            <GuestBar />
            <a className="settings-row" href="/zhytomyr">
              <MapIcon />
              {lang === 'uk' ? 'Меню Житомира' : 'Zhytomyr menus'}
              <ArrowUpRight />
            </a>
            <a className="settings-row" href="/about">
              <Info />
              {lang === 'uk' ? 'Про Fynway' : 'About Fynway'}
              <ArrowUpRight />
            </a>
            <ActivityChoice />
            {catalog?.meta.mode === 'demo' && (
              <div className="preference-group">
                <button className="settings-row" onClick={() => open('lab')}>
                  <Info />
                  {t.lab}
                  <ArrowRight />
                </button>
                {(!multiCity || selectedCity.id === 'zhytomyr') && <Report />}
                {staffPortals && (
                  <a className="settings-row" href="/owner/places">
                    <Store />
                    {t.forPlace}
                    <ArrowUpRight />
                  </a>
                )}
              </div>
            )}
            <section className="map-sources">
              <h3>{t.mapSources}</h3>
              {mapSources.map(({ url, name }) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {name}
                  <ArrowUpRight />
                </a>
              ))}
            </section>
          </>
        )}
        {screen === 'lab' && (
          <>
            <Brand />
            <h3>
              {multiCity
                ? lang === 'uk'
                  ? 'Шукайте заклади за стравою, бюджетом і відстанню.'
                  : 'Find places by food, budget and distance.'
                : t.about}
            </h3>
            <p>{t.previewMode}</p>
            {staffPortals && (
              <>
                <a className="primary" href="/owner/places">
                  <Store />
                  {t.forPlace}
                  <ArrowRight />
                </a>
                <a className="secondary" href="/team/login">
                  {t.team}
                  <ArrowRight />
                </a>
              </>
            )}
          </>
        )}
        {screen === 'filters' && (
          <FilterSheet
            returning={current.action === 'point' || !!current.panelOffset}
            value={draft}
            update={update}
            available={catalog?.data.map((c) => c.key)}
            point={() => open('origin')}
            submit={(choice = draft) => {
              if (choice.radiusMeters && !choice.origin) {
                update(choice);
                open('origin');
              } else {
                setMenuSearch(!!choice.dishQuery?.trim());
                apply(choice);
                back();
              }
            }}
          />
        )}
        {screen === 'origin' && (
          <>
            {(!pickOnMap || pickerFailed) && (
              <div className="location-art" aria-hidden="true">
                <svg viewBox="0 0 200 118" fill="none">
                  <path
                    d="m10 101 24-55 49-12 40 12 43-11 24 55-58 18-58-15Z"
                    fill="#dee9ff"
                  />
                  <path d="m83 34 40 12 9 62-58-15Z" fill="#c0d4ff" />
                  <path
                    d="m26 64 50-10 50 15 49-12M57 41 40 97m110-58 17 58"
                    stroke="white"
                    strokeWidth="5"
                  />
                  <path
                    d="M47 81q9-20 26-7t30-2"
                    stroke="#325fff"
                    strokeWidth="3"
                    strokeDasharray="2 6"
                    strokeLinecap="round"
                  />
                  <circle cx="47" cy="81" r="5" fill="#0a3cff" />
                  <ellipse
                    cx="103"
                    cy="72"
                    rx="13"
                    ry="5"
                    fill="#0a3cff"
                    opacity=".2"
                  />
                </svg>
                <Brand variant="mark" />
              </div>
            )}
            <p className={'location-lead' + (pending ? ' notice' : '')}>
              {pickOnMap && !pickerFailed
                ? t.mapHelp
                : pending
                  ? t.pending
                  : draft.origin
                    ? t.activeOrigin
                    : t.whereHint}
            </p>
            {!pickerFailed &&
              (pickOnMap ? (
                <div className="choose-map">
                  <Suspense fallback={<Loading />}>
                    <PointMap
                      preference={mapStyle}
                      choose={locate}
                      value={draft.origin}
                      fail={() => failPicker(true)}
                    />
                  </Suspense>
                </div>
              ) : (
                <button
                  className={
                    (window.isSecureContext && navigator.geolocation
                      ? 'secondary'
                      : 'primary') + ' select-map'
                  }
                  onClick={() => {
                    gps.cancel();
                    picking(true);
                  }}
                >
                  <MapIcon />
                  {t.onMap}
                </button>
              ))}
            {pickerFailed && <p role="status">{t.mapFail}</p>}
            <PointPicker
              status={gps.status}
              cityCenter={() => locate(selectedCity.viewport.center)}
              locate={() => {
                cancelRetry.current = gps.request(locate);
              }}
            />
            {(draft.origin || draft.radiusMeters) && (
              <button
                className="secondary clear-location"
                onClick={() => locate(null)}
              >
                {draft.origin ? t.clear : t.remove}
              </button>
            )}
          </>
        )}
        {screen === 'preview' &&
          !selected &&
          (busy ? (
            <Loading />
          ) : (
            <div className="message">
              <p>{t.missingPin}</p>
              <a className="primary" href={'/places/' + current.id}>
                {t.details}
              </a>
            </div>
          ))}
        {screen === 'group' && selected && (
          <Rows
            {...listing}
            active=""
            places={places.filter((p) => groupIds.includes(p.id))}
          />
        )}
        {current.id &&
          (selected || fromSaved || comparing || fromDraw || fromTrail) &&
          (screen === 'preview' ||
            screen === 'detail' ||
            screen === 'menu') && (
            <Suspense fallback={<Loading />}>
              <RecordView
                key={current.id + screen}
                searchOrigin={applied.origin}
                id={current.id}
                view={screen}
                onMissing={fromDraw && !comparing ? draw.withdrawn : undefined}
                matches={selected?.matchedDishes}
                target={current.target}
                compare={
                  comparing
                    ? undefined
                    : () => {
                        compare([current.id!]);
                        open('pick', current.id);
                      }
                }
                distance={
                  fromSaved || fromTrail ? null : selected?.distanceMeters
                }
                details={() => {
                  take('.preview .photo', '.detail .photo');
                  open('detail', current.id);
                }}
                menu={(target) => {
                  take('.preview .photo', '.menu .photo');
                  open('menu', current.id, target);
                }}
              />
            </Suspense>
          )}
      </Panel>
    </main>
  );
}
