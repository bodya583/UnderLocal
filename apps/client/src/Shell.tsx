import { lazy, Suspense, useEffect } from 'react';
import { uuid } from '@underlocal/contracts/fynway';
import { Brand, Loader } from './Brand';
import { useCopy, Locale, Switch } from './prototype/locale';
import { MapPinOff } from 'lucide-react';
import './shell.css';
const Team = lazy(() => import('./team/Team'));
import './prototype/style.css';
import './prototype/panels.css';
import './prototype/welcome.css';
const Direct = lazy(() => import('./prototype/Record'));
const Discovery = lazy(() => import('./prototype/App'));
if (location.pathname === '/prototype') history.replaceState(null, '', '/');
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
  const { t } = useCopy();
  useTitle(t.missing);
  return (
    <main className="fallback">
      <header>
        <Brand />
        <Switch />
      </header>
      <section>
        <MapPinOff />
        <h1>{t.missing}</h1>
        <a className="primary" href="/">
          {t.returnHome}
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
        ) : ['/', '/explore'].includes(path) ? (
          <Discovery />
        ) : (
          <Landing />
        )}
      </Suspense>
    </Locale>
  );
}
