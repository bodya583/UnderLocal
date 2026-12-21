import { useMemo, useState } from 'react';
import { ArrowUpRight, Map, Navigation, Search, X } from 'lucide-react';
import { Brand } from './Brand';
import { useCopy } from './prototype/locale';
import './cityMenus.css';

// Official menu extracts. Never translate an item price into a bill or invent a pin.
type Choice = [string, number];
type Chain = { name: string; url: string; address: string; items: Choice[] };
const fries: Choice = ['Картопля фрі люкс · 300 г', 200];
const oki = 'https://okidoki.zt.ua/menyu/';
const venues: Chain[] = [
  {
    name: 'Nexx Pizza',
    url: 'https://nexxpizza.com/',
    address: 'майдан Визволення, 8а',
    items: [
      ['Італійська м’ясна · 540 г', 249],
      ['Сторі чіз з горіхами та грушею · 540 г', 275],
      ['Гостра з ананасами та курчам · 590 г', 269],
    ],
  },
  {
    name: 'OKI DOKI',
    url: oki,
    address: 'вул. Домбровського, 17',
    items: [['Піца «Тропічна»', 280], fries, ['Сирні кульки', 235]],
  },
  { name: 'OKI DOKI', url: oki, address: 'вул. Київська, 86', items: [fries] },
  {
    name: 'Fiche Pizza',
    url: 'https://fichepizza.com.ua/zhytomyr/',
    address: 'вул. Театральна, 3',
    items: [
      ['Картопля фрі з курячим попкорном та сиром · 250 г', 149],
      ['Кріспбургер', 189],
      ['Курячий попкорн', 159],
    ],
  },
  ...[
    'майдан Перемоги, 3',
    'вул. Київська, 77',
    'площа Житній ринок, 1',
    'просп. Миру, 15-А',
  ].map((address) => ({
    name: 'Час Поїсти',
    url: 'https://chaspoisty.com/',
    address,
    items: [],
  })),
];
const clean = (s: string) => s.toLocaleLowerCase('uk').replaceAll(/[’ʼ']/g, '');
export default function CityMenus() {
  const { lang } = useCopy(),
    uk = lang === 'uk';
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
        <a href="/explore?view=map">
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
            <h2>{p.name}</h2>
            <p>{p.address}</p>
            <dl>
              {p.items.map(([dish, price]) => (
                <div key={dish}>
                  <dt>{dish}</dt>
                  <dd>{price} ₴</dd>
                </div>
              ))}
            </dl>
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
