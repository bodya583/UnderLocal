import { locales, routes, type Locale } from '@underlocal/contracts';
import { Bookmark, Compass, LogIn, LogOut, UserRoundPlus } from 'lucide-react';
import { NavLink, Outlet, Route, Routes, useNavigate } from 'react-router';
import { isLoggedIn, logout } from './api';
import { Brand } from './Brand';
import { RequireAuth } from './components/RequireAuth';
import { CatalogPage } from './pages/CatalogPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { VenuePage } from './pages/VenuePage';
import { VerifyPage } from './pages/VerifyPage';
import './site.css';
import './pages.css';

function Layout({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const home = locale === 'uk' ? routes.home : routes.catalog[locale];
  return (
    <div className="site">
      <header>
        <NavLink to={home} aria-label="Fynway, на головну">
          <Brand />
        </NavLink>
        <nav aria-label="Основне меню">
          <NavLink to={home} end>
            <Compass />
            Каталог
          </NavLink>
          <NavLink to={routes.favorites[locale]}>
            <Bookmark />
            Обране
          </NavLink>
          {isLoggedIn() ? (
            <button
              type="button"
              onClick={() => {
                logout();
                navigate(routes.login[locale], { replace: true });
              }}
            >
              <LogOut />
              Вийти
            </button>
          ) : (
            <>
              <NavLink to={routes.login[locale]}>
                <LogIn />
                Вхід
              </NavLink>
              <NavLink to={routes.register[locale]}>
                <UserRoundPlus />
                Реєстрація
              </NavLink>
            </>
          )}
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <footer>
        <NavLink to={home}>Знайти заклад у Житомирі</NavLink>
      </footer>
    </div>
  );
}

function Protected({ locale }: { locale: Locale }) {
  return (
    <RequireAuth locale={locale}>
      <CatalogPage locale={locale} />
    </RequireAuth>
  );
}

export function App() {
  return (
    <Routes>
      {locales.map((locale) => (
        <Route key={locale} element={<Layout locale={locale} />}>
          {locale === 'uk' && (
            <Route path={routes.home} element={<Protected locale={locale} />} />
          )}
          <Route
            path={routes.catalog[locale]}
            element={<Protected locale={locale} />}
          />
          <Route
            path={routes.cafes[locale]}
            element={<Protected locale={locale} />}
          />
          <Route
            path={routes.venue[locale]}
            element={<VenuePage locale={locale} />}
          />
          <Route
            path={routes.favorites[locale]}
            element={<FavoritesPage locale={locale} />}
          />
          <Route
            path={routes.login[locale]}
            element={<LoginPage locale={locale} />}
          />
          <Route
            path={routes.register[locale]}
            element={<RegisterPage locale={locale} />}
          />
          <Route
            path={routes.verify[locale]}
            element={<VerifyPage locale={locale} />}
          />
        </Route>
      ))}
    </Routes>
  );
}
