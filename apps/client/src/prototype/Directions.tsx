import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  Footprints,
  Landmark,
  LocateFixed,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  cities,
  pilot,
  withinCity,
  routeResponse,
  pathLifetime,
  type Point,
  type PlaceDetail,
  type RouteRequest,
  type RouteResponse,
} from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
import { localText } from './Record';
import { useMapSettings } from './MapSettings';
import { useLocationRequest } from './PointPicker';
import './directions.css';

function MissingMap() {
  const { lang } = useCopy();
  return (
    <p role="status">
      {lang === 'uk'
        ? 'Карта недоступна. Скористайтеся адресою або Google Maps.'
        : 'Map unavailable. Use the address or open Google Maps.'}
    </p>
  );
}
const PointMap = lazy(() =>
  import('./PointMap').catch(() => ({ default: MissingMap })),
);
const PathMap = lazy(() =>
  import('./PathMap').catch(() => ({ default: MissingMap })),
);
type Start = { point: Point; label: 'search' | 'centre' | 'pin' | 'gps' };
const messages = {
  NO_PATH: [
    'Пішого шляху не знайдено. Спробуйте інше місце старту.',
    'No walking route found. Try a different start.',
  ],
  OUTSIDE_AREA: [
    'Старт має бути в межах Житомира.',
    'Choose a starting point in Zhytomyr.',
  ],
  ROUTE_TIMEOUT: [
    'Розрахунок затягнувся. Спробуйте ще раз.',
    'The request timed out. Please try again.',
  ],
  RATE_LIMITED: [
    'Ліміт запитів вичерпано. Спробуйте пізніше.',
    'Request limit reached. Try again later.',
  ],
  UNSUPPORTED_MODE: [
    'Цей спосіб пересування недоступний.',
    'This travel mode is unavailable.',
  ],
  NOT_FOUND: [
    'Заклад більше недоступний.',
    'This place is no longer available.',
  ],
  VERSION_CONFLICT: [
    'Дані закладу змінилися. Відкрийте картку знову.',
    'This place has changed. Reopen the place to refresh it.',
  ],
  UNAVAILABLE: [
    'Розрахунок зараз недоступний. Можна відкрити Google Maps.',
    'Routing unavailable. You can still open Google Maps.',
  ],
  EXPIRED: [
    'Час перегляду минув. Побудуйте маршрут ще раз.',
    'This route has expired. Request a new one.',
  ],
};
type Issue = keyof typeof messages;
export default function Directions({
  place,
  origin,
  close,
}: {
  place: PlaceDetail;
  origin: Point | null;
  close: () => void;
}) {
  const { lang, t, length } = useCopy();
  const w = (uk: string, en: string) => (lang === 'uk' ? uk : en);
  const labels = {
    search: w('Місце пошуку', 'Search location'),
    centre: w('Центр Житомира', 'Zhytomyr city centre'),
    pin: w('Вибрана точка', 'Chosen point'),
    gps: w('Моє місце', 'My location'),
  };
  const [preference] = useMapSettings();
  const [start, setStart] = useState<Start | null>(
    origin && withinCity(pilot, origin)
      ? { point: origin, label: 'search' }
      : null,
  );
  const [planning, plan] = useState(false);
  const [mapFailed, problem] = useState(false);
  const [path, show] = useState<RouteResponse>();
  const [busy, wait] = useState(false);
  const [error, report] = useState<Issue>();
  const pending = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const gps = useLocationRequest();
  const locating = gps.status === 'locating';
  const failMap = useCallback(() => problem(true), []);
  const stop = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    wait(false);
    show(undefined);
    report(undefined);
    problem(false);
  }, []);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: 'nearest' });
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', stop);
    return () => {
      pending.current?.abort();
      pending.current = null;
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', stop);
    };
  }, [stop]);
  useEffect(() => {
    if (!path) return;
    const timer = setTimeout(
      () => {
        stop();
        report('EXPIRED');
      },
      Math.max(0, Date.parse(path.requestedAt) + pathLifetime - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [path, stop]);
  function choose(next: Start | null) {
    gps.cancel();
    stop();
    plan(false);
    if (next && !withinCity(pilot, next.point)) {
      setStart(null);
      report('OUTSIDE_AREA');
      return;
    }
    setStart(next);
  }
  // A delayed location update must invalidate an earlier request.
  const previous = useRef(origin);
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = origin;
    if (last?.lat !== origin?.lat || last?.lng !== origin?.lng) {
      choose(
        origin && withinCity(pilot, origin)
          ? { point: origin, label: 'search' }
          : null,
      );
    }
  }, [origin]);
  function pick() {
    choose(null);
    plan(true);
  }
  async function build() {
    if (!start || busy || locating || planning || pending.current) return;
    stop();
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    const timer = setTimeout(() => controller.abort(), 10000);
    let reason: Issue = 'UNAVAILABLE';
    try {
      const request: RouteRequest = {
        origin: start.point,
        destinationId: place.id,
        revisionId: place.revisionId,
        mode: 'walk',
        consent: true,
      };
      const result = await fetch('/api/directions', {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      const payload = await result.json();
      if (!result.ok) {
        const code = payload.error?.code;
        if (typeof code === 'string' && Object.hasOwn(messages, code))
          reason = code as Issue;
        throw Error();
      }
      const next = routeResponse.parse(payload.data);
      if (
        next.destinationId !== place.id ||
        Math.abs(Date.now() - Date.parse(next.requestedAt)) > pathLifetime
      )
        throw Error();
      if (pending.current === controller && !controller.signal.aborted)
        show(next);
    } catch {
      if (pending.current === controller)
        report(controller.signal.aborted ? 'ROUTE_TIMEOUT' : reason);
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        wait(false);
        pending.current = null;
      }
    }
  }
  const reset = () => choose(null);
  const time =
    path &&
    new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', {
      timeZone: 'Europe/Kyiv',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(path.requestedAt));
  const unavailable = error === 'NOT_FOUND' || error === 'VERSION_CONFLICT';
  return (
    <section className="path-plan" aria-labelledby="path-title">
      <header className="path-title">
        <h3 ref={title} id="path-title" tabIndex={-1}>
          <Footprints />
          {w('Пішки у Fynway', 'Walk with Fynway')}
        </h3>
        <button
          type="button"
          onClick={close}
          aria-label={w('Закрити піший маршрут', 'Close walking route')}
        >
          <X />
        </button>
      </header>
      <div className="path-pair">
        <div>
          <i>A</i>
          <b>
            {start
              ? labels[start.label]
              : w('Звідки йдемо?', 'Where will you start?')}
          </b>
          {start && (
            <button className="path-change" onClick={reset}>
              {w('Змінити', 'Change')}
            </button>
          )}
        </div>
        <div>
          <i>B</i>
          <span>{localText(place.address, lang)}</span>
        </div>
      </div>
      {!start && !planning && !locating && (
        <div className="path-options">
          {origin && withinCity(pilot, origin) && (
            <button onClick={() => choose({ point: origin, label: 'search' })}>
              <LocateFixed />
              {labels.search}
            </button>
          )}
          <button
            className="path-gps"
            onClick={() => {
              stop();
              gps.request((point) => choose({ label: 'gps', point }));
            }}
          >
            <LocateFixed />
            {labels.gps}
          </button>
          <button className="path-pick" onClick={pick}>
            <MapPin />
            {w('На карті', 'Pick on map')}
          </button>
          <button
            className="path-city"
            onClick={() =>
              choose({ point: cities[pilot].viewport.center, label: 'centre' })
            }
          >
            <Landmark />
            {labels.centre}
          </button>
        </div>
      )}
      {gps.status && <p role="status">{t[gps.status]}</p>}
      {planning &&
        (mapFailed ? (
          <MissingMap />
        ) : (
          <Suspense fallback={<p role="status">{t.loading}</p>}>
            <PointMap
              localOnly
              value={null}
              preference={preference}
              fail={failMap}
              choose={(point) => choose({ point, label: 'pin' })}
            />
          </Suspense>
        ))}
      {(busy || planning || locating) && (
        <button className="secondary path-cancel" onClick={reset}>
          {t.guestCancel}
        </button>
      )}
      {error && (
        <p className="path-error" role="alert">
          {messages[error][lang === 'uk' ? 0 : 1]}
        </p>
      )}
      {start && !path && !busy && !unavailable && (
        <>
          <p className="path-privacy">
            <ShieldCheck />
            {w(
              'Натискаючи «Побудувати», ви передаєте координати старту й закладу локальному серверу Fynway та його сервісу openrouteservice. Радіус пошуку не зміниться.',
              'Selecting “Build route” sends both points to the local Fynway server and its openrouteservice instance. Your search radius stays the same.',
            )}
          </p>
          <button className="primary path-build" onClick={build}>
            {w('Побудувати', 'Build route')}
            <ArrowRight />
          </button>
        </>
      )}
      {busy && (
        <p className="path-loading" role="status">
          {w('Шукаємо піший шлях…', 'Finding a walking route…')}
        </p>
      )}
      {path && (
        <div className="path-result">
          <div role="status" className="path-stats">
            <div>
              <small>{w('Пішки за маршрутом', 'Walking distance')}</small>
              <strong>{length(Math.round(path.routeMeters))}</strong>
            </div>
            {path.durationSeconds !== null && (
              <div>
                <small>{w('Орієнтовно', 'Estimated time')}</small>
                <strong>
                  {Math.ceil(path.durationSeconds / 60)} {w('хв', 'min')}
                </strong>
              </div>
            )}
          </div>
          {mapFailed ? (
            <MissingMap />
          ) : (
            <Suspense fallback={<p role="status">{t.loading}</p>}>
              <PathMap path={path} preference={preference} fail={failMap} />
            </Suspense>
          )}
          <p className="path-credits">
            {w('Розраховано о', 'Calculated at')} {time} · {path.provider}
            <br />
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
            >
              {path.attribution}
            </a>
          </p>
          <button className="secondary path-clear" onClick={reset}>
            {w('Очистити маршрут', 'Clear route')}
          </button>
        </div>
      )}
    </section>
  );
}
