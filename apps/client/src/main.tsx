/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router';
import { Compass, Bookmark, LogIn, Activity } from 'lucide-react';
import { Brand, Loader } from './Brand';
import './site.css';
import { Diagnostics } from './pages/Diagnostics';
import { CatalogPage } from './pages/CatalogPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LoginPage } from './pages/LoginPage';
import { VenuePage } from './pages/VenuePage';

const root = createRoot(document.getElementById('root')!);
if (import.meta.env.DEV && location.pathname === '/prototype') {
  root.render(<Loader />);
  void import('./prototype/App')
    .then(({ default: Prototype }) => root.render(<Prototype />))
    .catch(() =>
      root.render(
        <div className="splash">
          <Brand />
          <h2>Не вдалося відкрити пошук</h2>
          <button className="primary" onClick={() => location.reload()}>
            Спробувати ще раз
          </button>
        </div>,
      ),
    );
} else {
  root.render(
    <BrowserRouter>
      <div className="site">
        <header>
          <NavLink to="/">
            <Brand />
          </NavLink>
          <nav aria-label="Основне меню">
            <NavLink to="/">
              <Compass />
              Каталог
            </NavLink>
            <NavLink to="/favorites">
              <Bookmark />
              Обране
            </NavLink>
            <NavLink to="/login">
              <LogIn />
              Вхід
            </NavLink>
          </nav>
          <NavLink to="/diagnostics" aria-label="Стан сервера" className="icon">
            <Activity />
          </NavLink>
        </header>
        <main>
          <Routes>
            <Route path="/" element={<CatalogPage />} />
            <Route path="/diagnostics" element={<Diagnostics />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/venues/:slug" element={<VenuePage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
          </Routes>
        </main>
        <footer>
          {import.meta.env.DEV && (
            <a href="/prototype">Відкрити прототип Житомира</a>
          )}
          <NavLink to="/diagnostics">
            <Activity />
            Стан сервера
          </NavLink>
        </footer>
      </div>
    </BrowserRouter>,
  );
}
