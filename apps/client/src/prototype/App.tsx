import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Search,
  SlidersHorizontal,
  MapPin,
  Map as MapIcon,
  Table2,
  FlaskConical,
  ChevronDown,
  Check,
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
import { center as O, prototype, PointPicker } from './PointPicker';
import { useTitle } from '../Shell';
import type { Filters, PlaceSummary } from '@underlocal/contracts/fynway';
import { useHandoff } from './Motion';
import { Brand } from '../Brand';
import { blank, Choices, Controls } from './Controls';
import { useCopy, Switch } from './locale';
import { RecordView } from './Record';
import { Panel, Place, MenuView } from './Panels';
import { Rows, Table, Loading, SortingMenu } from './Results';
import { useCatalogue, useCategories } from './catalogue';
import { Scheme } from './Scheme';
import { find, ordered, type Sort, type Order } from './guide';
import { initial, useScreens } from './history';
import './style.css';
import './map.css';
import './panels.css';
import './welcome.css';

const VectorMap = lazy(() => import('./VectorMap'));
const cases = [
  'normal',
  'delay',
  'error',
  'empty',
  'offline',
  'denied',
  'long',
] as const;
type Scenario = (typeof cases)[number];
const compact = matchMedia('(max-width: 820px)');
const original: Order = { field: 'standard', descending: false };
export default function Discovery() {
  const { t, count, price, length } = useCopy();

  const [draft, setDraft] = useState<Filters>(initial.filters);
  const [applied, setApplied] = useState<Filters>(initial.filters);
  const [mobile, setMobile] = useState(compact.matches);
  const [view, setView] = useState<'map' | 'table' | 'list'>(() =>
    initial.view === 'list' && !compact.matches ? 'table' : initial.view,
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
      if (!compact.matches) setView((v) => (v === 'list' ? 'map' : v));
    };
    compact.addEventListener('change', resize);
    return () => compact.removeEventListener('change', resize);
  }, []);
  const [order, setOrder] = useState<Order>(original);
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [fakeBusy, setBusy] = useState(false);
  const [hover, highlight] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const screen = current.screen;
  const results = frames.some((f) => f.screen === 'results');
  const take = useHandoff(screen);
  const editing = frames.some((f) => f.screen === 'filters');
  useEffect(() => {
    if (screen === 'results') setDraft(applied);
  }, [screen, applied]);
  const { catalog, retry: retryCats } = useCategories();
  const live = useCatalogue(applied, results && !prototype);
  const [mapFailed, flagMap] = useState(false);
  const [groupIds, setGroup] = useState<string[]>([]);
  const busy = prototype ? fakeBusy : live.loading && !live.data;
  const query = useMemo(
    () =>
      !prototype
        ? { data: live.data?.data ?? [] }
        : find(paused ? { ...applied, radiusMeters: null } : applied),
    [applied, paused, live.data],
  );
  const failed =
    (live.issue && !live.data) || scenario === 'error' || 'error' in query;
  const places = useMemo(
    () =>
      ordered('data' in query && scenario !== 'empty' ? query.data : [], order),
    [query, scenario, order],
  );
  const selected = places.find((p) => p.id === current.id);
  const long = scenario === 'long';
  const limited =
    Number(!!applied.averageBillMaxMinor) + Number(!!applied.radiusMeters);
  const active = selected?.id ?? hover;
  const pending = !!draft.radiusMeters && !draft.origin;
  useEffect(() => {
    if (!fakeBusy) return;
    const timer = setTimeout(() => setBusy(false), 1900);
    return () => clearTimeout(timer);
  }, [fakeBusy, applied]);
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
    setBusy(scenario === 'delay');
    highlight('');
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
    if (value.category)
      take(
        '.cuisines [aria-pressed="true"] .food-art',
        '.tools [aria-pressed="true"] .food-art',
      );
    setView('map');
    setOrder(original);
    apply(value);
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
      '[data-place="' + p.id + '"]:focus .photo',
      'dialog[open] .preview .photo',
    );
    open('preview', p.id);
  }
  function reset() {
    apply(blank);
    setOrder(original);
    setScenario('normal');
    setBusy(false);
  }
  const listing = { places, select, long, active };
  const sorting = { order, sort, origin: !!applied.origin };
  const point = () => start('origin');
  const message = busy || failed || places.length === 0;
  const tabs = (
    <nav className="view-switch" aria-label={t.view}>
      {(['list', 'map', 'table'] as const).map((mode) => {
        const Icon = mode === 'map' ? MapIcon : mode === 'list' ? List : Table2;
        return (
          <button
            key={mode}
            aria-pressed={view === mode}
            className={'tab-' + mode}
            onClick={() => setView(mode)}
          >
            <Icon />
            {t[mode]}
          </button>
        );
      })}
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
    group: prototype ? t.overlap : t.nearbyGroup,
  }[screen];
  useTitle(title || (results ? t.title : t.home));
  return (
    <main className={'fyn ' + (results ? 'explore view-' + view : 'welcome')}>
      <header className="top">
        <div className="identity">
          {results && (
            <button
              className="icon go-home"
              onClick={home}
              aria-label={t.returnHome}
              data-tip={t.returnHome}
            >
              <ArrowLeft />
            </button>
          )}
          <Brand />
          <button
            className="city"
            onClick={() => (results ? point() : open('origin'))}
            aria-label={t.city + ' · ' + t.location}
          >
            <MapPin />
            {t.city}
            <ChevronDown />
          </button>
        </div>
        {results && (
          <div className="search">
            <Search />
            <input
              ref={input}
              type="search"
              aria-label={t.search}
              placeholder={t.search}
              maxLength={80}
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
          </div>
        )}
        <div className="utilities">
          {(prototype ||
            catalog?.meta.mode === 'demo' ||
            live.data?.meta.mode === 'demo') && (
            <button
              className="demo"
              aria-label={t.lab}
              title={t.lab}
              data-return="lab"
              onClick={() => open('lab')}
            >
              <FlaskConical />
              <span>{prototype ? t.demo : t.shortDemo}</span>
              <small>{t.shortDemo}</small>
              <ChevronDown />
            </button>
          )}
          <Switch />
        </div>
      </header>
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
        <section className="start">
          <div className="ask">
            <h1 tabIndex={-1} id="screen-start">
              {t.home.slice(0, -1)}
              <em>?</em>
            </h1>
            <p>{t.intro}</p>
            {draft.q && (
              <button className="query" onClick={() => update({ q: '' })}>
                <Search />
                {draft.q}
                <X />
              </button>
            )}
            <Choices
              available={catalog?.data.map((c) => c.key)}
              value={draft}
              update={update}
              hero
            />
            <button
              className="browse"
              data-return="all"
              onClick={() => show(blank)}
            >
              {t.browse}
              <ArrowUpRight />
            </button>
          </div>
          <section className="preferences">
            <Controls
              value={draft}
              update={update}
              point={() => open('origin')}
            />
            <button
              className="primary submit"
              data-return="submit"
              onClick={() => show(draft)}
            >
              <MapIcon />
              {t.submit}
              <ArrowRight />
            </button>
          </section>
        </section>
      ) : (
        <div className="layout">
          <section className="catalog">
            <div className="tools">
              <div className="headline">
                <h1 id="screen-start" tabIndex={-1}>
                  {t.title.slice(0, t.title.lastIndexOf(' '))}{' '}
                  <em>{t.title.slice(t.title.lastIndexOf(' ') + 1)}</em>
                </h1>
                <button
                  className="filter secondary"
                  aria-label={t.filters}
                  onClick={() => start('filters')}
                >
                  <SlidersHorizontal />
                  {t.filters}
                  {limited > 0 && <b>{limited}</b>}
                </button>
              </div>
              <Choices
                available={catalog?.data.map((c) => c.key)}
                value={applied}
                update={apply}
              />
              {limited > 0 && (
                <div className="limits">
                  {applied.averageBillMaxMinor !== null && (
                    <button
                      onClick={() => apply({ averageBillMaxMinor: null })}
                    >
                      {t.cap} {price(applied.averageBillMaxMinor)}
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
                scenario +
                '-' +
                [
                  applied.q,
                  applied.category,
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
                            setScenario('normal');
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
          {view !== 'table' && (
            <div className="mapbox">
              {view === 'map' && mobile && !message && (
                <button
                  className="map-filters secondary"
                  aria-label={t.filters}
                  onClick={() => start('filters')}
                >
                  <SlidersHorizontal />
                  {t.filters}
                  {limited ? ' · ' + limited : ''}
                </button>
              )}
              {scenario === 'offline' || mapFailed ? (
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
                      setScenario('normal');
                    }}
                  >
                    <RefreshCw />
                    {t.retry}
                  </button>
                </div>
              ) : !prototype ? (
                <Suspense fallback={<Loading />}>
                  <VectorMap
                    places={places}
                    active={active}
                    origin={applied.origin}
                    radius={applied.radiusMeters}
                    point={point}
                    highlight={highlight}
                    fail={() => flagMap(true)}
                    useCenter={(origin) => apply({ origin })}
                    choose={(group) => {
                      setGroup(group.map((p) => p.id));
                      take('.marker button:focus span', 'dialog[open]');
                      open(group.length > 1 ? 'group' : 'preview', group[0].id);
                    }}
                  />
                </Suspense>
              ) : (
                <Scheme
                  places={message ? [] : places}
                  active={active}
                  origin={!!applied.origin}
                  point={point}
                  highlight={highlight}
                  choose={(group) => {
                    take('.marker button:focus span', 'dialog[open]');
                    if (group.length > 1) open('group', group[0].id);
                    else open('preview', group[0].id);
                  }}
                />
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
      <Panel
        demo={prototype || catalog?.meta.mode === 'demo'}
        screen={screen}
        back={back}
        close={close}
        title={title}
        nested={frames.length > (results ? 3 : 2)}
        expand={
          screen === 'preview' && selected
            ? () => open('detail', selected.id)
            : undefined
        }
      >
        {screen === 'lab' && (
          <>
            <p>{prototype ? t.mode : t.previewMode}</p>
            {!prototype && (
              <a className="secondary" href="/team/login">
                {t.team}
                <ArrowRight />
              </a>
            )}
            {prototype && (
              <>
                <h4>{t.conditions}</h4>
                <div className="scenarios">
                  {cases.map((c) => (
                    <button
                      key={c}
                      aria-pressed={scenario === c}
                      onClick={() => {
                        setScenario(c);
                        setBusy(results && c === 'delay');
                        back();
                      }}
                    >
                      {t[c]}
                      {scenario === c && <Check />}
                    </button>
                  ))}
                </div>
              </>
            )}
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
            {scenario === 'denied' && (
              <p role="status" className="warn">
                {t.noGPS}
              </p>
            )}
            {pending && <p className="notice">{t.pending}</p>}
            {!prototype && (
              <PointPicker
                active={screen === 'origin'}
                choose={locate}
                value={draft.origin}
              />
            )}
            {prototype && <p>{t.simHelp}</p>}
            <button
              className={prototype ? 'primary' : 'secondary'}
              onClick={() => locate(O)}
            >
              <LocateFixed />
              {t.use}
            </button>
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
            places={places.filter((p) =>
              !prototype
                ? groupIds.includes(p.id)
                : p.point.lat === selected.point.lat &&
                  p.point.lng === selected.point.lng,
            )}
          />
        )}
        {!prototype &&
          selected &&
          (screen === 'preview' ||
            screen === 'detail' ||
            screen === 'menu') && (
            <RecordView
              key={selected.id + screen}
              id={selected.id}
              view={screen}
              distance={selected.distanceMeters}
              details={() => {
                take('.preview .photo', '.detail .photo');
                open('detail', selected.id);
              }}
              menu={() => {
                take('.preview .photo', '.menu .photo');
                open('menu', selected.id);
              }}
            />
          )}
        {prototype &&
          (screen === 'preview' || screen === 'detail') &&
          selected && (
            <Place
              p={selected}
              long={long}
              full={screen === 'detail'}
              details={() => {
                take('.preview .photo', '.detail .photo');
                open('detail', selected.id);
              }}
              menu={() => {
                take('.preview .photo', '.menu .photo');
                open('menu', selected.id);
              }}
            />
          )}
        {prototype && screen === 'menu' && selected && (
          <MenuView p={selected} />
        )}
      </Panel>
    </main>
  );
}
