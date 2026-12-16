import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { RecordView } from './Record';
import { Panel } from './Panels';
import { staffPortals } from '../Suggestions';
import { Report } from './Report';
import { ComparePlaces } from './ComparePlaces';
import { Reel, Rows, Loading, SortingMenu } from './Results';
import { useCatalogue, useCategories } from './catalogue';
import { ordered, type Sort, type Order } from './guide';
import { initial, useScreens } from './history';
import './style.css';
import './map.css';
import './panels.css';
import './welcome.css';
import './explore.css';
import './liquid.css';
import './glass.css';
import { FilterSheet, Tags, featureCount } from './FilterSheet';
import { Install } from '../offline/Controls';
import { MapSettings, useMapSettings } from './MapSettings';
import './discovery.css';
import './mobile.css';
import { GuestBar } from './GuestProfile';

const VectorMap = lazy(() => import('./VectorMap'));
const PointMap = lazy(() => import('./PointMap'));
const compact = matchMedia('(max-width: 820px)');
const original: Order = { field: 'standard', descending: false };
export default function Discovery() {
  const copy = useCopy();
  const { t, count, length, lang } = copy;

  const [draft, setDraft] = useState<Filters>(initial.filters);
  const [applied, setApplied] = useState<Filters>(initial.filters);
  const gps = useLocationRequest((origin) => {
    setDraft((d) => ({ ...d, origin }));
    setApplied((a) => ({ ...a, origin }));
  });
  const [mobile, setMobile] = useState(compact.matches);
  const [mapStyle, changeMapStyle] = useMapSettings();
  const [view, setView] = useState<'map' | 'list'>(() => initial.view);
  const { current, open, back, frames, close, home } = useScreens(
    applied,
    view,
  );
  const [comparison, compare] = useState<string[]>(
    initial.selected ? [initial.selected] : [],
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
  const live = useCatalogue(applied, results);
  const [mapFailed, flagMap] = useState(false);
  const [groupIds, setGroup] = useState<string[]>([]);
  const busy = live.loading && !live.data;
  const failed = live.issue && !live.data;
  const places = useMemo(
    () => ordered(live.data?.data ?? [], order),
    [live.data, order],
  );
  const comparing = frames.some((f) => f.screen === 'pick');
  const scope = useMemo(
    () => ({ ...blank, origin: applied.origin }),
    [applied.origin],
  );
  const all = useCatalogue(scope, comparing, true);
  const selected = (comparing ? all.data?.data : places)?.find(
    (p) => p.id === current.id,
  );
  const long = false;
  const limited =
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
        field !== 'standard' && order.field === field && !order.descending,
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
  function start(screen: 'filters' | 'origin') {
    setDraft(applied);
    open(screen);
  }
  function show(value: Filters) {
    value = { ...value, include: [], exclude: [] };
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
  function select(p: PlaceSummary) {
    take(
      '[data-place="' + p.id + '"]:focus .photo, .reel button:focus .photo',
      'dialog[open] .preview .photo',
    );
    open('preview', p.id);
  }
  function reset() {
    apply(blank);
    setOrder(original);
  }
  const listing = { places, select, long, active };
  const sorting = { order, sort, origin: !!applied.origin };
  const point = () => start('origin');
  const message = busy || failed || places.length === 0;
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
  const title = {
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
          <button
            className={listOnly ? 'return-map tab-map' : 'go-home'}
            id={view === 'map' ? 'screen-start' : undefined}
            aria-label={listOnly ? t.map : t.quick}
            title={listOnly ? t.map : t.quick}
            onClick={listOnly ? () => setView('map') : home}
          >
            {listOnly ? <MapIcon /> : <Brand variant="mark" />}
          </button>
          <div className="search">
            <Search />
            <input
              ref={input}
              type="search"
              aria-label={t.search}
              placeholder={mobile || view === 'list' ? t.shortSearch : t.search}
              maxLength={80}
              onKeyDown={(e) => {
                if (e.key === 'Enter') live.retry();
              }}
              value={applied.q}
              onChange={(e) => apply({ q: e.target.value })}
            />
            {applied.q ? (
              <button
                aria-label={t.reset + ' · ' + t.query}
                onClick={() => {
                  apply({ q: '' });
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
          <button className="city-choice" onClick={() => open('origin')}>
            <MapPin />
            {t.city}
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
                  {t.placesLabel}
                </h1>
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
                  <Tags value={applied} update={apply} />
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
                  <span key={busy ? 'busy' : failed ? 'fail' : places.length}>
                    {busy ? t.loading : failed ? t.error : count(places.length)}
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
                  keys.join(','),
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
                  <h3>{failed ? t.failed : t.none}</h3>
                  <p>
                    {failed
                      ? !navigator.onLine
                        ? t.offlineNet
                        : t.retryInfo
                      : t.lead}
                  </p>
                  {!failed && filterCount > 0 && (
                    <button
                      className="primary edit-criteria"
                      onClick={() => start('filters')}
                    >
                      <SlidersHorizontal />
                      {t.filters} · {filterCount}
                    </button>
                  )}
                  <button
                    className={failed || !filterCount ? 'primary' : 'secondary'}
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
                  {!failed && <Report />}
                </div>
              ) : (
                <Rows {...listing} highlight={highlight} />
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
                (keys.length > 0 || featureCount(applied) > 0) && (
                  <div className="selected-kinds">
                    <Tags value={applied} update={apply} />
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
              {view === 'map' && !message && !mapFailed && (
                <Reel
                  {...listing}
                  current={spot}
                  point={point}
                  expand={(p) => open('detail', p.id)}
                  highlight={(id) => {
                    highlight('');
                    setSpot(id);
                  }}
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
        {screen === 'settings' && (
          <>
            <div className="preference-group">
              <LanguageSetting />
              <button className="settings-row" onClick={() => open('origin')}>
                <LocateFixed />
                <span>
                  {t.locationRow}
                  <small>{draft.origin ? t.chosen : t.city}</small>
                </span>
                <ArrowRight />
              </button>
            </div>
            <Install />
            <MapSettings value={mapStyle} change={changeMapStyle} />
            <GuestBar />
            {catalog?.meta.mode === 'demo' && (
              <div className="preference-group">
                <button className="settings-row" onClick={() => open('lab')}>
                  <Info />
                  {t.lab}
                  <ArrowRight />
                </button>
                <Report />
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
            <h3>{t.about}</h3>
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
            submit={() => {
              if (pending) open('origin');
              else {
                apply(draft);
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
              cityCenter={() => locate({ lat: 50.25465, lng: 28.65867 })}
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
          (selected || fromSaved || comparing) &&
          (screen === 'preview' ||
            screen === 'detail' ||
            screen === 'menu') && (
            <RecordView
              key={current.id + screen}
              id={current.id}
              view={screen}
              compare={
                comparing
                  ? undefined
                  : () => {
                      compare([current.id!]);
                      open('pick', current.id);
                    }
              }
              distance={fromSaved ? null : selected?.distanceMeters}
              details={() => {
                take('.preview .photo', '.detail .photo');
                open('detail', current.id);
              }}
              menu={() => {
                take('.preview .photo', '.menu .photo');
                open('menu', current.id);
              }}
            />
          )}
      </Panel>
    </main>
  );
}
