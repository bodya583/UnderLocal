/// <reference types="vite/client" />
import './theme';
import './offline/boot';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { Brand, Loader } from './Brand';
import './site.css';
import { Shell } from './Shell';
import './prototype/polish.css';

const example = /^\/(catalog|login|favorites|venues\/[^/]+)$/.test(
  location.pathname,
);
const LegacyDemo = lazy(async () => {
  // Vite development can serve the shell directly, bypassing Express redirects.
  const health = await fetch('/api/health', {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (health?.data?.mode === 'demo') return import('./LegacyDemo');
  location.replace(
    location.pathname === '/favorites' ? '/saved' : '/explore?view=list',
  );
  return { default: Loader };
});
const Diagnostics = lazy(() =>
  import('./pages/Diagnostics').then(({ Diagnostics }) => ({
    default: Diagnostics,
  })),
);
function App() {
  if (!example && location.pathname !== '/diagnostics') return <Shell />;
  return (
    <Suspense fallback={<Loader />}>
      {example ? (
        <LegacyDemo />
      ) : (
        <div className="site">
          <header>
            <a href="/">
              <Brand />
            </a>
          </header>
          <main>
            <Diagnostics />
          </main>
        </div>
      )}
    </Suspense>
  );
}

createRoot(document.getElementById('root')!).render(
  <>
    <Brand variant="metadata" />
    <App />
  </>,
);
