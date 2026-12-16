import { locales, routes, type Locale } from '@underlocal/contracts';
import { Link, Outlet, Route, Routes } from 'react-router';
import { CatalogPage } from './pages/CatalogPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LoginPage } from './pages/LoginPage';
import { VenuePage } from './pages/VenuePage';

function Layout({ locale }: { locale: Locale }) {
  return (
    <>
      <nav>
        <Link to={routes.catalog[locale]}>Каталог</Link> ·{' '}
        <Link to={routes.favorites[locale]}>Обране</Link> ·{' '}
        <Link to={routes.login[locale]}>Вхід</Link>
      </nav>
      <main>
        <Outlet />
      </main>
    </>
  );
}

export function App() {
  return (
    <Routes>
      {locales.map((locale) => (
        <Route key={locale} element={<Layout locale={locale} />}>
          {locale === 'uk' && (
            <Route
              path={routes.home}
              element={<CatalogPage locale={locale} />}
            />
          )}
          <Route
            path={routes.catalog[locale]}
            element={<CatalogPage locale={locale} />}
          />
          <Route
            path={routes.cafes[locale]}
            element={<CatalogPage locale={locale} />}
          />
          <Route path={routes.venue[locale]} element={<VenuePage />} />
          <Route path={routes.favorites[locale]} element={<FavoritesPage />} />
          <Route path={routes.login[locale]} element={<LoginPage />} />
        </Route>
      ))}
    </Routes>
  );
}
