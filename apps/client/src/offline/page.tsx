import '../theme';
import { createRoot } from 'react-dom/client';
import { Brand } from '../Brand';
import { Locale } from '../prototype/locale';
import { Cards } from './Cards';

createRoot(document.getElementById('root')!).render(
  <Locale>
    <Brand variant="metadata" />
    <main className="pocket-page">
      <Brand variant="icon" />
      <Cards />
    </main>
  </Locale>,
);
