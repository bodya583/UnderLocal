import { useMemo, useState } from 'react';
import { ArrowUpRight, Map, Navigation, Search, X } from 'lucide-react';
import { Brand } from './Brand';
import { useCopy } from './prototype/locale';
import './cityMenus.css';

import { localVenues as venues } from '@underlocal/contracts/fynway';
const clean = (s: string) => s.toLocaleLowerCase('uk').replaceAll(/[’ʼ']/g, '');
export default function CityMenus() {
  const { lang } = useCopy(),
    uk = lang === 'uk';
  const linked = !!document.querySelector('meta[name=fynway-city-listings]');
  const [query, search] = useState('');
  const [budget, limit] = useState(0);
  const rows = useMemo(
    () =>
      venues.flatMap((p) => {
        const match = clean(p.name + ' ' + p.address).includes(
          clean(query.trim()),
        );
        const items = p.items.filter(
          ([name, price]) =>
            (match || clean(name).includes(clean(query.trim()))) &&
            (!budget || price <= budget),
        );
        return items.length || (!budget && match) ? [{ ...p, items }] : [];
      }),
    [query, budget],
  );
  return (
    <main className="city-menus">
      <nav>
        <a href="/">
          <Brand
            variant={
              document.documentElement.hasAttribute('data-night')
                ? 'white'
                : 'wordmark'
            }
          />
        </a>
        <a href={linked ? '/explore?view=map&local=1' : '/explore?view=map'}>
          <Map size={19} />
          {uk ? 'Карта' : 'Map'}
        </a>
      </nav>
      <h1>{uk ? 'Меню Житомира' : 'Zhytomyr menus'}</h1>
      <p>
        {uk
          ? 'Вибрані страви й ціни із сайтів закладів. Ціни в залі можуть відрізнятися. Перед замовленням звірте меню за посиланням.'
          : 'Selected items and prices from venue websites. In-store prices may differ. Check the linked menu before ordering.'}
      </p>
      <section className="city-tools">
        <label>
          <Search size={20} />
          <input
            type="search"
            value={query}
            placeholder={
              uk ? 'Заклад, адреса або страва' : 'Venue, address or dish'
            }
            aria-label={uk ? 'Пошук у меню' : 'Search menus'}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div>
          {[150, 200, 300].map((n) => (
            <button
              key={n}
              aria-pressed={budget === n}
              onClick={() => limit(n === budget ? 0 : n)}
            >
              {uk ? 'до' : 'up to'} {n} ₴
            </button>
          ))}
        </div>
      </section>
      {!rows.length && (
        <section>
          <p>{uk ? 'Серед цих страв збігів немає.' : 'No matching items.'}</p>
          <button
            onClick={() => {
              limit(0);
              search('');
            }}
          >
            <X />
            {uk ? 'Очистити' : 'Clear'}
          </button>
        </section>
      )}
      <div className="city-grid">
        {rows.map((p) => (
          <article key={p.address}>
            <h2>
              {linked ? <a href={'/places/' + p.id}>{p.name}</a> : p.name}
            </h2>
            <p>{p.address}</p>
            <dl>
              {p.items.map(([dish, price]) => (
                <div key={dish}>
                  <dt>{dish}</dt>
                  <dd>{price} ₴</dd>
                </div>
              ))}
            </dl>
            {linked && (
              <a
                className="city-pin"
                href={'/explore?view=map&local=1&selected=' + p.id}
              >
                <Map size={16} />
                {uk ? 'Показати на карті' : 'Find on map'}
              </a>
            )}
            <footer>
              <a href={p.url} target="_blank" rel="noopener noreferrer">
                {uk ? 'Сайт закладу' : 'Venue website'}
                <ArrowUpRight size={17} />
              </a>
              <a
                href={
                  'https://www.google.com/maps/dir/?' +
                  new URLSearchParams({
                    api: '1',
                    destination: p.address + ', Житомир, Україна',
                  })
                }
                rel="noopener noreferrer"
                target="_blank"
              >
                <Navigation size={16} />
                {uk ? 'Маршрут' : 'Directions'}
              </a>
            </footer>
          </article>
        ))}
      </div>
    </main>
  );
}
