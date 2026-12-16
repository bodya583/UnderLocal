/// <reference types="vite/client" />
import './theme';
import './offline/boot';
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

import { Shell } from './Shell';
import './prototype/polish.css';
function App() {
  if (
    !/^\/(catalog|login|diagnostics|favorites|venues\/[^/]+)$/.test(
      location.pathname,
    )
  )
    return <Shell />;
  return (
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
          <a href="/">Знайти заклад у Житомирі</a>
          <NavLink to="/diagnostics">
            <Activity />
            Стан сервера
          </NavLink>
        </footer>
      </div>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <>
    <Brand variant="metadata" />
    <App />
  </>,
);
