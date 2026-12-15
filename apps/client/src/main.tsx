/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { Diagnostics } from './pages/Diagnostics';
import { CatalogPage } from './pages/CatalogPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LoginPage } from './pages/LoginPage';
import { VenuePage } from './pages/VenuePage';

const root = createRoot(document.getElementById('root')!);
if (import.meta.env.DEV && location.pathname === '/prototype') {
  void import('./prototype/App').then(({ default: Prototype }) =>
    root.render(<Prototype />),
  );
} else {
  root.render(
    <BrowserRouter>
      <nav>
        <Link to="/">Каталог</Link> · <Link to="/favorites">Обране</Link> ·{' '}
        <Link to="/login">Вхід</Link>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/diagnostics" element={<Diagnostics />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/venues/:slug" element={<VenuePage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
        </Routes>
      </main>
    </BrowserRouter>,
  );
}
