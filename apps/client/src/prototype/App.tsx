import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Settings,
  Info,
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  MapPin,
  Map as MapIcon,
  Table2,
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
import { center as O, PointPicker } from './PointPicker';
import { Saved, SavedFeedback, SavedLink } from './Saved';
import { useTitle } from '../Shell';
import type { PlaceSummary } from '@underlocal/contracts/fynway';
import { useHandoff } from './Motion';
import { Brand } from '../Brand';
import {
  blank,
  chosen,
  withPicks,
  Choices,
  Controls,
  budgetText,
  type Filters,
} from './Controls';
import { QuickSearch } from './QuickSearch';
import { categories } from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
import { RecordView } from './Record';
import { Panel } from './Panels';
import { Reel, Rows, Table, Loading, SortingMenu } from './Results';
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
  const [mobile, setMobile] = useState(compact.matches);
  const [view, setView] = useState<'map' | 'table' | 'list'>(
    () => initial.view,
  );
  const { current, open, back, frames, close, home } = useScreens(
    applied,
    view,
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
  const [pickerFailed, failPicker] = useState(false);
  useEffect(() => {
    if (current.screen !== 'origin') {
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
  const selected = places.find((p) => p.id === current.id);
  const long = false;
  const limited =
    Number(!!(applied.averageBillMinMinor || applied.averageBillMaxMinor)) +
    Number(!!applied.radiusMeters);
  const active = selected?.id || hover || spot;
  const mapVisible = view === 'map' || (!mobile && view === 'list');
  const keys = chosen(applied);
  const filterCount = limited + Number(!!keys.length);
  const pending = !!draft.radiusMeters && !draft.origin;

  useEffect(() => {
    if (screen !== 'results') return;
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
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
  const tabs = (
    <nav
      className="view-switch glass-rail"
      data-view={fromSaved ? 'saved' : view}
      aria-label={t.view}
    >
      {(['map', 'list', 'table'] as const).map((mode) => {
        const Icon = mode === 'map' ? MapIcon : mode === 'list' ? List : Table2;
        return (
          <button
            key={mode}
            aria-label={t[mode]}
            title={t[mode]}
            aria-pressed={!fromSaved && view === mode}
            className={'tab-' + mode}
            onClick={() =>
              setView(
                mode === 'list' && !mobile && view === 'list' ? 'map' : mode,
              )
            }
          >
            <Icon />
            <span>{t[mode]}</span>
          </button>
        );
      })}
      <SavedLink show={() => open('saved')} />
    </nav>
  );
  const title = {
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
      {!results && (
        <div className="liquid" aria-hidden="true">
          <i />
          <i />
          <i />
          <span />
          <span />
        </div>
      )}
      {results ? (
        <header className="floating-bar">
          <button
            className="go-home"
            id={view === 'map' ? 'screen-start' : undefined}
            aria-label={t.quick}
            title={t.quick}
            onClick={home}
          >
            <svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
              <path d="M7 10 10 5Q12 2 16 2H28C34 2 31 10 25 10H16C12 10 11 14 7 14Q4 14 7 10M2 24 5 19Q7 16 12 16H23C29 16 26 24 20 24H12C8 24 8 30 3 30Q-2 30 2 24" />
            </svg>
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
            onClick={() => open('settings')}
            aria-label={t.settings}
            title={t.settings}
          >
            <Settings />
          </button>
        </header>
      ) : (
        <header className="welcome-head">
          <Brand />
          <button className="city-choice" onClick={() => open('origin')}>
            <MapPin />
            {t.city}
          </button>
          {catalog?.meta.mode === 'demo' && (
            <button className="demo" onClick={() => open('lab')}>
              {t.shortDemo}
            </button>
          )}
          <button
            className="gear"
            onClick={() => open('settings')}
            aria-label={t.settings}
          >
            <Settings />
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
                  id={view !== 'map' ? 'screen-start' : undefined}
                  tabIndex={-1}
                >
                  {t.title.slice(0, t.title.lastIndexOf(' '))}{' '}
                  <em>{t.title.slice(t.title.lastIndexOf(' ') + 1)}</em>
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
                  <button
                    className="primary"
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
                </div>
              ) : view === 'table' ? (
                <Table
                  {...listing}
                  {...sorting}
                  point={point}
                  mobile={mobile}
                />
              ) : (
                <Rows {...listing} highlight={highlight} />
              )}
            </div>
          </section>
          {mapVisible && (
            <div className="mapbox">
              {catalog?.meta.mode === 'demo' && (
                <button className="map-demo" onClick={() => open('lab')}>
                  <i />
                  {t.shortDemo}
                </button>
              )}

              {view === 'map' && keys.length > 0 && (
                <div className="selected-kinds">
                  {categories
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
                  <button
                    className="primary"
                    onClick={() => setView(mobile ? 'list' : 'table')}
                  >
                    {mobile ? t.list : t.table}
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
              ) : view === 'map' && message ? null : (
                <Suspense fallback={<Loading />}>
                  <VectorMap
                    places={places}
                    active={active}
                    focusPlace={spot}
                    drawer={view === 'list'}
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
          {tabs}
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
        demo={catalog?.meta.mode === 'demo'}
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
        {screen === 'saved' && <Saved open={open} browse={back} />}
        {screen === 'settings' && (
          <>
            <div className="setting-brand">
              <Brand />
              <strong>{t.city}</strong>
            </div>
            <GuestBar />
            <button className="settings-row" onClick={() => open('origin')}>
              <LocateFixed />
              {draft.origin ? t.chosen : t.location}
              <ArrowRight />
            </button>
            {catalog?.meta.mode === 'demo' && (
              <>
                <button className="settings-row" onClick={() => open('lab')}>
                  <Info />
                  {t.lab}
                  <ArrowRight />
                </button>
                <a className="settings-row" href="/owner/places">
                  <Store />
                  {t.forPlace}
                  <ArrowUpRight />
                </a>
              </>
            )}
          </>
        )}
        {screen === 'lab' && (
          <>
            <p>{t.previewMode}</p>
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
        {screen === 'filters' && (
          <>
            <Choices
              available={catalog?.data.map((c) => c.key)}
              value={draft}
              update={update}
            />
            <Controls
              value={draft}
              update={update}
              point={() => open('origin')}
            />
            <div className="actions">
              <button className="secondary" onClick={() => setDraft(blank)}>
                <RotateCcw />
                {t.reset}
              </button>
              <button
                className="primary"
                data-return="apply"
                onClick={() => {
                  if (pending) open('origin');
                  else {
                    apply(draft);
                    back();
                  }
                }}
              >
                {t.apply}
                <ArrowRight />
              </button>
            </div>
          </>
        )}
        {screen === 'origin' && (
          <>
            <div className="point-symbol">
              <LocateFixed />
            </div>
            {pending && <p className="notice">{t.pending}</p>}
            {!pickerFailed &&
              (pickOnMap ? (
                <div className="choose-map">
                  <Suspense fallback={<Loading />}>
                    <PointMap
                      choose={locate}
                      value={draft.origin}
                      fail={() => failPicker(true)}
                    />
                  </Suspense>
                </div>
              ) : (
                <button
                  className="secondary select-map"
                  onClick={() => picking(true)}
                >
                  <MapIcon />
                  {t.onMap}
                </button>
              ))}
            {pickerFailed && <p role="status">{t.mapFail}</p>}
            <PointPicker
              active={screen === 'origin'}
              choose={locate}
              value={draft.origin}
            />
            {catalog?.meta.mode === 'demo' && (
              <button
                className="secondary demo-point"
                onClick={() => locate(O)}
              >
                <LocateFixed />
                {t.use}
              </button>
            )}
            {(draft.origin || draft.radiusMeters) && (
              <button className="secondary" onClick={() => locate(null)}>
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
          (selected || fromSaved) &&
          (screen === 'preview' ||
            screen === 'detail' ||
            screen === 'menu') && (
            <RecordView
              key={current.id + screen}
              id={current.id}
              view={screen}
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
