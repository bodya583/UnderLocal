import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Check,
  ChevronRight,
  Map,
  BookOpen,
  Navigation,
  RefreshCw,
  Footprints,
  X,
  LocateFixed,
} from 'lucide-react';
import { trailList, type Trail } from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
import { localText } from './Record';
import type { MapPreference } from './MapSettings';
import { placeDirections, type TrailMemory } from '../trails';
import './trails.css';
const TrailMap = lazy(() =>
  import('./TrailMap').catch(() => ({ default: () => <MapNotice /> })),
);
function MapNotice() {
  const { lang } = useCopy();
  return (
    <p role="status">
      {lang === 'uk'
        ? 'Карта недоступна. Усі зупинки є в списку.'
        : 'Map unavailable. All stops are listed below.'}
    </p>
  );
}

export default function Trails({
  memory,
  preference,
  open,
}: {
  memory: TrailMemory;
  preference: MapPreference;
  open: (screen: 'detail' | 'menu', id: string) => void;
}) {
  const { t, lang } = useCopy(),
    w = (uk: string, en: string) => (lang === 'uk' ? uk : en);
  const [data, show] = useState<Trail[]>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [selected, select] = useState(memory.selected);
  const [map, setMap] = useState(memory.map);
  const [mapFailed, noMap] = useState(false);
  const [, redraw] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let pending: AbortController | undefined;
    async function load() {
      pending?.abort();
      pending = undefined;
      if (document.hidden) {
        show(undefined);
        return;
      }
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch('/api/trails', {
          cache: 'no-store',
          credentials: 'omit',
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const next = trailList.parse((await response.json()).data);
        if (pending !== controller) return;
        show((old) =>
          JSON.stringify(old) === JSON.stringify(next) ? old : next,
        );
        fail(false);
      } catch {
        if (pending === controller) {
          show(undefined);
          fail(true);
        }
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    const timer = setInterval(load, 15000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    window.addEventListener('pageshow', load);
    return () => {
      const previous = pending;
      pending = undefined;
      previous?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
      window.removeEventListener('pageshow', load);
    };
  }, [attempt]);
  useLayoutEffect(() => {
    const target = memory.returnTo;
    if (!data || !target) return;
    delete memory.returnTo;
    const parent = body.current?.closest('.panel-body');
    if (!parent) return;
    parent.scrollTop = target.scroll;
    parent
      .querySelector<HTMLElement>(
        '[data-return="' + CSS.escape(target.key) + '"]',
      )
      ?.focus({ preventScroll: true });
  }, [data, memory]);
  const reload = () => {
    fail(false);
    retry((x) => x + 1);
  };
  if (!data || data.length === 0)
    return (
      <section className="trail-message">
        <Footprints aria-hidden="true" />
        <h3 role="status">
          {failed
            ? w('Не вдалося оновити зупинки', 'Could not refresh stops')
            : !data
              ? t.loading
              : w('Поки немає доступних маршрутів', 'No trails available yet')}
        </h3>
        {(failed || data) && (
          <>
            <p>
              {failed
                ? w(
                    'Перевірте з’єднання та спробуйте ще раз.',
                    'Check your connection and try again.',
                  )
                : w(
                    'Поверніться до списку закладів або перевірте пізніше.',
                    'Return to the place list or check back later.',
                  )}
            </p>
            <button className="secondary" onClick={reload}>
              <RefreshCw />
              {w('Оновити', 'Refresh')}
            </button>
          </>
        )}
      </section>
    );
  const trail = data.find((p) => p.id === selected) ?? data[0];
  const key = trail.id + '/' + trail.revision;
  const done = memory.visited.get(key) ?? new Set<string>();
  const stops = trail.stops.filter((s) => s !== null);
  const total = stops.filter((p) => done.has(p.id)).length;
  function toggle(id: string) {
    if (done.has(id)) done.delete(id);
    else done.add(id);
    memory.visited.set(key, done);
    redraw((x) => x + 1);
  }
  function visit(screen: 'detail' | 'menu', id: string) {
    memory.selected = trail.id;
    memory.returnTo = {
      key: screen + id,
      scroll: body.current?.closest('.panel-body')?.scrollTop ?? 0,
    };
    open(screen, id);
  }
  const label = w('Зупинка', 'Stop');
  return (
    <div className="trail-page" ref={body}>
      {selected && !data.some((p) => p.id === selected) && (
        <p role="status">
          {w(
            'Попередній маршрут більше недоступний.',
            'The previous trail is no longer available.',
          )}
        </p>
      )}
      {data.length > 1 && (
        <nav aria-label={w('Оберіть маршрут', 'Choose a trail')}>
          {data.map((r, index) => (
            <button
              key={r.id}
              aria-pressed={r.id === trail.id}
              onClick={() => {
                memory.selected = r.id;
                select(r.id);
                noMap(false);
              }}
            >
              {index + 1}. {r.title[lang]}
            </button>
          ))}
        </nav>
      )}
      <div className="trail-intro">
        <small>
          <Footprints aria-hidden="true" />
          {w('Житомир · Тестова добірка', 'Zhytomyr · Sample trail')}
        </small>
        <h3>{trail.title[lang]}</h3>
        <p>{trail.description[lang]}</p>
      </div>
      <div className="trail-toolbar">
        <div role="status">
          <b>
            {total} / {stops.length}
          </b>{' '}
          {w('відвідано', 'visited')}
        </div>
        <button
          type="button"
          aria-expanded={map && !mapFailed}
          onClick={() => {
            memory.map = !map || mapFailed;
            setMap(memory.map);
            noMap(false);
          }}
        >
          {mapFailed ? <RefreshCw /> : map ? <X /> : <Map />}
          {mapFailed
            ? w('Ще раз', 'Retry map')
            : map
              ? w('Сховати карту', 'Hide map')
              : t.map}
        </button>
      </div>
      {map &&
        (mapFailed ? (
          <MapNotice />
        ) : (
          <Suspense fallback={<p role="status">{t.loading}</p>}>
            <TrailMap
              trail={trail}
              preference={preference}
              fail={() => noMap(true)}
              select={(id: string) => {
                const el = document.getElementById('trail-' + id);
                el?.focus({ preventScroll: true });
                el?.scrollIntoView({ block: 'nearest' });
              }}
            />
          </Suspense>
        ))}
      <ol
        className="trail-stops"
        aria-label={w('Зупинки за порядком', 'Stops in order')}
      >
        {trail.stops.map((s, i) => {
          const number = String(i + 1).padStart(2, '0');
          if (!s)
            return (
              <li className="trail-lost" key={i}>
                <span>{number}</span>
                <p>{w('Зупинка недоступна', 'Stop unavailable')}</p>
              </li>
            );
          const name = localText(s.name, lang),
            visited = done.has(s.id);
          return (
            <li key={s.id} className={visited ? 'visited' : ''}>
              <button
                className="trail-check"
                aria-pressed={visited}
                aria-label={
                  label +
                  ' ' +
                  (i + 1) +
                  ' · ' +
                  name +
                  ' · ' +
                  w('Відвідано', 'Visited')
                }
                onClick={() => toggle(s.id)}
              >
                {number}
                {visited && <Check aria-hidden="true" />}
              </button>
              <div className="trail-facts">
                <button
                  className="trail-detail"
                  id={'trail-' + s.id}
                  data-return={'detail' + s.id}
                  onClick={() => visit('detail', s.id)}
                >
                  {name}
                  <ChevronRight />
                </button>
                <p>{localText(s.address, lang)}</p>
                <div className="trail-links">
                  {s.menu === 'none' ? (
                    <small>{w('Меню немає', 'No menu')}</small>
                  ) : (
                    <button
                      data-return={'menu' + s.id}
                      onClick={() => visit('menu', s.id)}
                    >
                      <BookOpen />
                      {t.menu}
                    </button>
                  )}
                  <a
                    rel="noopener noreferrer"
                    target="_blank"
                    href={placeDirections(s.point, 'demo')!}
                    aria-label={t.routeLabel + ' · ' + name}
                  >
                    <Navigation />
                    {w('Як дістатися', 'Directions')}
                  </a>
                </div>
                {s.menu === 'stale' && (
                  <small>
                    {w(
                      'Меню давно не оновлювали. Уточніть ціни.',
                      'This menu may be outdated. Check prices with the venue.',
                    )}
                  </small>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="trail-note">
        <LocateFixed aria-hidden="true" />
        <p>
          {w(
            'Натискайте номери відвіданих зупинок. Позначки діють до оновлення сторінки.',
            'Tap the numbers to mark visits. Marks reset on page reload.',
          )}
        </p>
      </div>
      <p className="trail-foot">
        {w(
          'Команда запропонувала порядок зупинок. Години роботи можуть змінюватися. Перевірте графік і адресу перед виходом. Навігація відкриється в Google Maps.',
          'Our team suggests this order. Opening hours can change. Check hours and addresses before leaving. Directions open in Google Maps.',
        )}
      </p>
    </div>
  );
}
