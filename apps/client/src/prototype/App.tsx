import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { O } from '@underlocal/contracts/demo';
import type { Filters, PlaceSummary } from '@underlocal/contracts/fynway';
import { Brand, Icon, Paper } from './art';
import { blank, Choices, Controls } from './Controls';
import { Locale, Switch, useCopy } from './locale';
import { demo, Panel, Preview, Detail, MenuView, Reveal } from './Panels';
import { Scheme, Rows } from './Results';
import { useScreens } from './history';
import '@fontsource-variable/manrope';
import './style.css';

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

function Discovery() {
  const { t, lang, count } = useCopy();
  const { current, open, back, frames } = useScreens();
  const [draft, setDraft] = useState<Filters>(blank);
  const [applied, setApplied] = useState<Filters>(blank);
  const [list, setList] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const results = frames.some((f) => f.screen === 'results');
  const editing = frames.some((f) => f.screen === 'filters');
  const screen = current.screen;
  const query = useMemo(() => demo.search(applied), [applied]);
  const failed = scenario === 'error' || 'error' in query;
  const places = 'data' in query && scenario !== 'empty' ? query.data : [];
  const selected = places.find((p) => p.id === current.id);
  const active = [
    applied.category,
    applied.averageBillMaxMinor,
    applied.radiusMeters,
  ].filter(Boolean).length;
  const long = scenario === 'long';
  const done = useCallback(() => setReveal(false), []);
  // Returning to results discards uncommitted panel edits, including browser Back.
  useEffect(() => {
    if (screen === 'results') setDraft(applied);
  }, [screen, applied]);
  useEffect(() => {
    if (!results) {
      setReveal(false);
      busy.current = false;
    }
  }, [results]);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setLoading(false), 1900);
    return () => clearTimeout(timer);
  }, [loading]);
  function update(changes: Partial<Filters>) {
    setDraft((d) => ({ ...d, ...changes }));
  }
  function apply(filters: Filters) {
    if (filters.radiusMeters && !filters.origin) {
      open('origin');
      return;
    }
    if (busy.current && !editing) return;
    setApplied(filters);
    setDraft(filters);
    setLoading(scenario === 'delay');
    if (editing) {
      back();
      return;
    }
    busy.current = true;
    setList(false);
    setReveal(!matchMedia('(prefers-reduced-motion: reduce)').matches);
    open('results');
  }
  function select(p: PlaceSummary) {
    open('preview', p.id);
  }
  const point = () => open('origin');
  const home = () => history.go(1 - frames.length);
  const reset = () => {
    setApplied(blank);
    setDraft(blank);
    setScenario('normal');
  };
  const badge = (
    <button
      className="badge"
      data-return="lab"
      onClick={() => open('lab')}
      title={t.lab}
    >
      <Icon name="lab" size={17} />
      {t.demo}
    </button>
  );
  const sliderProps = { value: draft, update, point };
  const listing = (
    <Rows
      category={applied.category}
      places={places}
      select={select}
      long={long}
    />
  );
  const footer = (
    <button
      data-return="apply"
      className="primary submit"
      onClick={() => apply(draft)}
    >
      <Icon name={editing ? 'check' : 'map'} size={23} />
      {editing ? t.apply : t.show}
      <Icon name="right" size={22} />
    </button>
  );
  return (
    <main className={'fyn ' + (results ? 'explore' : 'welcome')}>
      {!results ? (
        <>
          <Paper />
          <div className="sheet">
            <header>
              <div className="identity">
                <Brand />
                <span className="city">
                  <Icon name="pin" size={18} />
                  {t.city}
                </span>
              </div>
              {badge}
              <Switch />
            </header>
            <div className="workspace">
              <section className="question">
                <h1 id="screen-start" tabIndex={-1}>
                  {t.title.slice(0, -2)}
                  <span className="accent">
                    {t.title.slice(-2)}
                    <svg
                      aria-hidden="true"
                      className="rays"
                      viewBox="0 0 46 46"
                    >
                      <path
                        d="M5 19 12 3M17 26 35 12M23 39 43 36"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h1>
                <p>{t.lead}</p>
                {draft.q && (
                  <button
                    className="term"
                    onClick={() => update({ q: '' })}
                    aria-label={t.reset + ' · ' + draft.q}
                  >
                    <Icon name="search" />
                    {draft.q}
                    <Icon name="close" />
                  </button>
                )}
                <Choices {...sliderProps} />
                <button
                  className="browse"
                  data-return="all"
                  onClick={() => apply(blank)}
                >
                  {t.all}
                  <Icon name="up" size={19} />
                </button>
              </section>
              <section className="criteria">
                <Controls {...sliderProps} />
                {footer}
              </section>
            </div>
          </div>
        </>
      ) : (
        <>
          <header className="result-head">
            <button className="icon" onClick={home} aria-label={t.home}>
              <Icon name="left" />
            </button>
            <Brand />
            {badge}
            <Switch />
          </header>
          <div className="toolbar">
            <label>
              <Icon name="search" />
              <input
                type="search"
                maxLength={80}
                placeholder={t.search}
                aria-label={t.search}
                value={applied.q}
                onChange={(e) => setApplied({ ...applied, q: e.target.value })}
              />
            </label>
            <button
              className="secondary"
              onClick={() => {
                setDraft(applied);
                open('filters');
              }}
              aria-label={t.filters}
            >
              <Icon name="filter" />
              <span>{t.filters}</span>
              {active || ''}
            </button>
          </div>
          <div className="result-body">
            <h1 id="screen-start" tabIndex={-1} aria-live="polite">
              {loading ? t.loading : failed ? t.failed : count(places.length)}
            </h1>
            {loading ? (
              <div className="skeleton" aria-busy="true" />
            ) : failed || !places.length ? (
              <section className="message">
                <Icon name={failed ? 'info' : 'search'} size={42} />
                {!failed && <h2>{t.none}</h2>}
                <button
                  className="primary"
                  onClick={failed ? () => setScenario('normal') : reset}
                >
                  {failed ? t.retry : t.resetAll}
                </button>
              </section>
            ) : (
              <div className={'stage' + (list ? ' list' : '')}>
                <aside className="catalog">{listing}</aside>
                <div className="mapbox">
                  {scenario === 'offline' ? (
                    <section className="message">
                      <p>{t.mapFail}</p>
                      <button className="primary" onClick={() => setList(true)}>
                        {t.list}
                      </button>
                      <button onClick={() => setScenario('normal')}>
                        {t.retry}
                      </button>
                    </section>
                  ) : (
                    <Scheme
                      category={applied.category}
                      places={places}
                      origin={applied.origin}
                      choose={(group) =>
                        group.length > 1
                          ? open('group', group[0].id)
                          : select(group[0])
                      }
                    />
                  )}
                </div>
                <nav className="rail" aria-label={t.results}>
                  <button
                    title={list ? t.map : t.list}
                    aria-label={list ? t.map : t.list}
                    onClick={() => setList(!list)}
                  >
                    <Icon name={list ? 'map' : 'list'} />
                  </button>
                  <button
                    title={t.choose}
                    aria-label={t.choose}
                    onClick={() => {
                      setDraft(applied);
                      point();
                    }}
                  >
                    <Icon name="target" />
                  </button>
                  <button title={t.home} aria-label={t.home} onClick={home}>
                    <Icon name="home" />
                  </button>
                </nav>
              </div>
            )}
          </div>
          {reveal && <Reveal done={done} />}
        </>
      )}
      {screen === 'lab' && (
        <Panel title={t.lab} back={back}>
          <p>{t.mode}</p>
          <div className="scenarios">
            {cases.map((c) => (
              <button
                key={c}
                aria-pressed={scenario === c}
                onClick={() => {
                  setScenario(c);
                  setLoading(results && c === 'delay');
                  back();
                }}
              >
                {t[c]}
                {scenario === c && <Icon name="check" />}
              </button>
            ))}
          </div>
        </Panel>
      )}
      {screen === 'filters' && (
        <Panel title={t.filters} back={back}>
          <Choices {...sliderProps} />
          <Controls {...sliderProps} />
          {footer}
          <div className="actions">
            <button onClick={() => setDraft(blank)}>{t.resetAll}</button>
            <button onClick={back}>{t.cancel}</button>
          </div>
        </Panel>
      )}
      {screen === 'origin' && (
        <Panel title={t.point} back={back}>
          {scenario === 'denied' && (
            <p role="status" className="warn">
              {t.noGPS}
            </p>
          )}
          {draft.radiusMeters && !draft.origin && (
            <p className="notice">{t.pending}</p>
          )}
          <p>{t.simHelp}</p>
          <button
            className="primary"
            onClick={() => {
              update({ origin: O });
              if (results && !editing) setApplied({ ...applied, origin: O });
              back();
            }}
          >
            <Icon name="target" />
            {t.use}
          </button>
          {(draft.origin || draft.radiusMeters) && (
            <button
              className="secondary"
              onClick={() => {
                const changes = { origin: null, radiusMeters: null };
                update(changes);
                if (results && !editing) setApplied({ ...applied, ...changes });
                back();
              }}
            >
              {draft.origin ? t.clear : t.remove}
            </button>
          )}
        </Panel>
      )}
      {screen === 'group' && selected && (
        <Panel title={t.overlap} back={back}>
          <Rows
            category={applied.category}
            places={places.filter(
              (p) =>
                p.point.lat === selected.point.lat &&
                p.point.lng === selected.point.lng,
            )}
            select={select}
            long={long}
          />
        </Panel>
      )}
      {screen === 'preview' && selected && (
        <Panel title={t.place} compact back={back}>
          <Preview
            category={applied.category}
            place={selected}
            long={long}
            details={() => open('detail', selected.id)}
            menu={() => open('menu', selected.id)}
          />
        </Panel>
      )}
      {screen === 'detail' && selected && (
        <Panel
          title={
            (lang !== selected.name.lang && selected.name.translation) ||
            selected.name.original
          }
          back={back}
        >
          <Detail id={selected.id} menu={() => open('menu', selected.id)} />
        </Panel>
      )}
      {screen === 'menu' && selected && (
        <Panel
          title={
            t.menu +
            ' · ' +
            ((lang !== selected.name.lang && selected.name.translation) ||
              selected.name.original)
          }
          back={back}
        >
          <MenuView id={selected.id} />
        </Panel>
      )}
    </main>
  );
}
export default function App() {
  return (
    <Locale>
      <Discovery />
    </Locale>
  );
}
