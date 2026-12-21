import { lazy, Suspense, useEffect } from 'react';
import { uuid } from '@underlocal/contracts/fynway';
import { staleCity, multiCity } from './city';
import { cities, pilot } from '@underlocal/contracts/fynway';
import { Suggestions } from './Suggestions';
import { Brand, Loader } from './Brand';
import { useCopy, Locale } from './prototype/locale';
import { PreferencesButton } from './PreferencesButton';
import { favouritesEnabled } from './prototype/favourites';
import { MapPinOff } from 'lucide-react';
import './shell.css';
const CityMenus = lazy(() => import('./CityMenus'));
const About = lazy(() => import('./About'));
const Portal = lazy(() => import('./team/Portal'));
const Team = lazy(() => import('./team/Team'));
import './prototype/style.css';
import './prototype/panels.css';
import './prototype/welcome.css';
import './prototype/sheets.css';
const Direct = lazy(() => import('./prototype/Record'));
const Discovery = lazy(() => import('./prototype/App'));
if (location.pathname === '/prototype') history.replaceState(null, '', '/');
const path = location.pathname;
const portal = path.match(/^\/(?:claim|owner\/places)\/([^/]+)$/);
const workspace =
  ['/owner/places', '/owner/login', '/team/claims'].includes(path) ||
  (portal && uuid.safeParse(portal[1]).success);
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
const missing = document.querySelector<HTMLMetaElement>(
  'meta[name="fynway-missing"]',
)?.content;
function Landing() {
  const { t, lang } = useCopy();
  const menu = missing === 'menu' && direct;
  const title = staleCity
    ? lang === 'uk'
      ? 'Це місто недоступне'
      : 'This city is unavailable'
    : menu
      ? t.noMenu
      : missing
        ? t.noPlace
        : t.missing;
  useTitle(title);
  return (
    <main className="fallback">
      <header>
        <Brand />
        <PreferencesButton />
      </header>
      <section>
        <MapPinOff />
        <h1>{title}</h1>
        {staleCity ? (
          <>
            <p>
              {lang === 'uk'
                ? 'Виберіть місто для пошуку.'
                : 'Choose a city to search.'}
            </p>
            {Object.values(cities)
              .filter((c) => multiCity || c.id === pilot)
              .map((c) => (
                <a
                  key={c.id}
                  className="primary"
                  href={
                    multiCity
                      ? '/explore?view=list&city=' + c.id
                      : '/explore?view=list'
                  }
                >
                  {c.names[lang]}
                </a>
              ))}
          </>
        ) : (
          <a
            className="primary"
            href={menu ? '/places/' + menu.id : missing ? '/explore' : '/'}
          >
            {menu ? t.place : missing ? t.backList : t.returnHome}
          </a>
        )}
      </section>
    </main>
  );
}
export function Shell() {
  return (
    <Locale>
      <Suggestions>
        <Suspense fallback={<Loader />}>
          {path === '/zhytomyr' ? (
            <CityMenus />
          ) : path === '/about' ? (
            <About />
          ) : missing || staleCity ? (
            <Landing />
          ) : workspace ? (
            <Portal />
          ) : editor ? (
            <Team />
          ) : direct ? (
            <Direct />
          ) : ['/', '/explore'].includes(path) ||
            (favouritesEnabled && path === '/saved') ? (
            <Discovery />
          ) : (
            <Landing />
          )}
        </Suspense>
      </Suggestions>
    </Locale>
  );
}
