/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router';
import { Compass, Bookmark, LogIn, Activity } from 'lucide-react';
import { Brand } from './Brand';
import './site.css';
import { Diagnostics } from './pages/Diagnostics';
import { CatalogPage } from './pages/CatalogPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LoginPage } from './pages/LoginPage';
import { VenuePage } from './pages/VenuePage';

const root = createRoot(document.getElementById('root')!);
import { Shell } from './Shell';
if (
  !/^\/(catalog|login|diagnostics|favorites|venues\/[^/]+)$/.test(
    location.pathname,
  )
) {
  root.render(<Shell />);
} else {
  root.render(
    <BrowserRouter>
      <div className="site">
        <header>
          <NavLink reloadDocument to="/">
            <Brand />
          </NavLink>
          <nav aria-label="Основне меню">
            <NavLink to="/catalog">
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
            <Route path="/catalog" element={<CatalogPage />} />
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
