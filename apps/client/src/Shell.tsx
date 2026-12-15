import { lazy, Suspense, useEffect, useState } from 'react';
import { uuid } from '@underlocal/contracts/fynway';
import type { Health } from '@underlocal/contracts';
import { Brand, Loader } from './Brand';
import { useCopy, Locale, Switch } from './prototype/locale';
import { MapPinOff } from 'lucide-react';
import './shell.css';
const Team = lazy(() => import('./team/Team'));
import './prototype/style.css';
const Direct = lazy(() => import('./prototype/Record'));
const Discovery = lazy(() => import('./prototype/App'));
const path = location.pathname;
const place = path.match(/^\/places\/([^/]+)(\/menu)?$/);
export const direct =
  place && uuid.safeParse(place[1]).success
    ? { id: place[1], menu: !!place[2] }
    : null;
const team = path.match(/^\/team\/(login|places)(?:\/([^/]+))?$/);
export const editor =
  team &&
  (!team[2] ||
    (team[1] === 'places' &&
      (team[2] === 'new' || uuid.safeParse(team[2]).success)))
    ? team
    : null;
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title + ' · Fynway';
  }, [title]);
}
function Landing() {
  const { t, lang } = useCopy();
  const [mode, setMode] = useState<Health['data']['mode']>();
  useEffect(() => {
    void fetch('/api/health')
      .then((r) => r.json())
      .then((h: Health) => setMode(h.data.mode))
      .catch(() => {});
  }, []);
  const known = direct || editor || path === '/' || path === '/explore';
  const title = direct
    ? direct.menu
      ? t.menu
      : t.place
    : editor
      ? t.team
      : path === '/'
        ? t.home
        : path === '/explore'
          ? t.title
          : t.missing;
  useTitle(title);
  return (
    <main className="fallback">
      <header>
        <Brand />
        <Switch />
      </header>
      <section>
        {!known && <MapPinOff />}
        <h1>{title}</h1>
        {import.meta.env.DEV && known && (
          <p>
            {lang === 'uk'
              ? 'Розробка · екран ще не підключено'
              : 'Development · screen pending'}
          </p>
        )}
        {mode === 'demo' && <p>{t.shortDemo}</p>}
        <a
          className="primary"
          href={
            direct?.menu
              ? '/places/' + direct.id
              : import.meta.env.DEV && path === '/'
                ? '/prototype'
                : '/'
          }
        >
          {direct?.menu ? t.place : t.returnHome}
        </a>
      </section>
    </main>
  );
}
export function Shell() {
  return (
    <Locale>
      <Suspense fallback={<Loader />}>
        {editor ? (
          <Team />
        ) : direct ? (
          <Direct />
        ) : import.meta.env.DEV &&
          ['/', '/explore', '/prototype'].includes(path) ? (
          <Discovery />
        ) : (
          <Landing />
        )}
      </Suspense>
    </Locale>
  );
}
