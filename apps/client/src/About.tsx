import { cities } from '@underlocal/contracts/fynway';
import { blank } from './prototype/Controls';
import { useCatalogue } from './prototype/catalogue';
import { useMapSettings } from './prototype/MapSettings';
import { Report } from './prototype/Report';
import { story } from './prototype/guide';
import './prototype/map.css';
import { useMemo, useEffect, lazy, Suspense, useState } from 'react';
import { ArrowUpRight, ArrowRight, MapPin, Plus } from 'lucide-react';
import { Brand } from './Brand';
import { useCopy } from './prototype/locale';
import { staffPortals } from './Suggestions';
import cup from './prototype/coffee.svg';
import lunch from './prototype/lunch.svg';
import cake from './prototype/dessert.svg';
import './about.css';

const MapPreview = lazy(() => import('./prototype/VectorMap'));
function Preview({
  bill,
  radius,
  category,
  href,
}: {
  bill: number;
  radius: number;
  category: string;
  href: string;
}) {
  const { lang } = useCopy(),
    uk = lang === 'uk';
  const [preference] = useMapSettings();
  const [selected, select] = useState('');
  const [failed, fail] = useState(false);
  const [price, settle] = useState(bill);
  useEffect(() => {
    const timer = setTimeout(() => settle(bill), 220);
    return () => clearTimeout(timer);
  }, [bill]);
  const filters = useMemo(
    () => ({
      ...blank,
      category: category as 'coffee' | 'lunch' | 'dessert',
      averageBillMaxMinor: price * 100,
      origin: radius ? cities.zhytomyr.viewport.center : null,
      radiusMeters: radius || null,
    }),
    [category, price, radius],
  );
  const { data, loading, issue, retry } = useCatalogue(filters, true, true);
  const places = data?.data ?? [];
  const active = places.find((p) => p.id === selected) ?? places[0];
  if (issue)
    return (
      <button onClick={retry}>{uk ? 'Повторити пошук' : 'Retry search'}</button>
    );
  if (!active)
    return (
      <p role="status">
        {loading
          ? uk
            ? 'Шукаємо…'
            : 'Searching…'
          : uk
            ? 'Збігів немає. Збільште відстань або бюджет.'
            : 'No matches. Increase the distance or budget.'}
      </p>
    );
  const place = story(active, lang);
  return (
    <div className="intro-results">
      {!failed && (
        <div className="intro-map">
          <Suspense
            fallback={<p>{uk ? 'Завантажуємо карту…' : 'Loading map…'}</p>}
          >
            <MapPreview
              preference={preference}
              places={places}
              active={active.id}
              focusPlace={selected || undefined}
              drawer={false}
              origin={filters.origin}
              radius={filters.radiusMeters}
              highlight={() => {}}
              point={() => location.assign(href)}
              fail={() => fail(true)}
              useCenter={() => location.assign(href)}
              choose={(rows) => {
                if (rows.length) select(rows[0].id);
              }}
            />
          </Suspense>
        </div>
      )}
      <div className="intro-result" aria-live="polite">
        <a href={'/places/' + active.id}>
          <b>{place.title}</b>
          <small>{place.address}</small>
        </a>
        <button
          onClick={() =>
            select(places[(places.indexOf(active) + 1) % places.length].id)
          }
          disabled={places.length < 2}
        >
          {places.indexOf(active) + 1} / {places.length}
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
export default function About() {
  const { lang } = useCopy(),
    w = (uk: string, en: string) => (lang === 'uk' ? uk : en);
  const options = [
    { key: 'coffee', icon: cup, text: w('Кава', 'Coffee') },
    { key: 'lunch', icon: lunch, text: w('Обід', 'Lunch') },
    { key: 'dessert', icon: cake, text: w('Десерти', 'Desserts') },
  ];
  const [selected, choose] = useState(0),
    [bill, set] = useState(300);
  const [preview, show] = useState(false),
    [radius, setRadius] = useState(0);
  const href =
    '/explore?view=map&category=' +
    options[selected].key +
    '&averageBillMaxMinor=' +
    bill * 100;
  const faq = [
    [
      w('Як встановити застосунок?', 'How do I install the app?'),
      w(
        'Відкрийте сайт через HTTPS. На iPhone у Safari натисніть «Поділитися» і «На початковий екран». На Android відкрийте меню Chrome та виберіть «Додати на головний екран».',
        'Open the HTTPS site. In Safari on iPhone, tap Share and Add to Home Screen. On Android, choose Add to Home screen in Chrome.',
      ),
    ],
    [
      w('Що зберігається в профілі?', 'What can I save?'),
      w(
        'Збережіть фільтри та заклади, створіть добірки або поверніться до відгуків. Історія пошуку вмикається окремо.',
        'Save searches and places, create collections and manage your reviews. Search history is opt-in.',
      ),
    ],
    [
      w('Як рахується відстань?', 'How is distance measured?'),
      w(
        'По прямій від вашої геолокації або вибраної точки. Натисніть стрілку біля закладу, щоб побачити маршрут у Google Maps.',
        'As the crow flies from your location or chosen point. Tap the arrow next to a venue for directions in Google Maps.',
      ),
    ],
    [
      w('Що означає бюджет?', 'What does the budget mean?'),
      w(
        'Це орієнтовний чек на одну людину. Ціну окремої страви перевіряйте в меню.',
        'It is the estimated bill per person. See the menu for individual prices.',
      ),
    ],
    [
      w('Як відкрити з телефона?', 'How can I open it on my phone?'),
      w(
        'Відкрийте адресу сайту на телефоні. Для локального показу під’єднайтеся до тієї ж мережі Wi-Fi. На захищеній версії відкрийте меню браузера й виберіть «Додати на головний екран».',
        'Open the site on your phone. For a local preview use the same Wi-Fi. On the secure version choose Add to Home Screen from your browser menu.',
      ),
    ],
    [
      w('Як додати свій заклад?', 'How do I add my venue?'),
      w(
        'Знайдіть свій заклад у каталозі та відкрийте деталі. Якщо заклад уже є, подайте заявку на керування. Якщо його немає, запропонуйте нове місце в налаштуваннях.',
        'Look up your venue and open its details to claim it, or suggest a new place in settings.',
      ),
    ],
  ];
  return (
    <main className="intro-site">
      <nav>
        <a href="/">
          <Brand variant="white" />
        </a>
        <a href="/explore?view=map">
          {w('Відкрити карту', 'Open map')}
          <ArrowUpRight />
        </a>
      </nav>
      <section className="intro-hero">
        <div>
          <span>
            <MapPin size={18} />
            {w('Житомир', 'Zhytomyr')}
          </span>
          <h1>
            {w('Куди підемо', 'Where shall we eat')}
            <br />
            {w('сьогодні?', 'today?')}
          </h1>
          <p>
            {w(
              'Кава дорогою на пари чи обід у центрі? Виберіть, чого хочеться і скільки готові витратити.',
              'Coffee before class or lunch downtown? Pick what sounds good and set your budget.',
            )}
          </p>
        </div>
        <section
          className="intro-picker"
          aria-label={w('Швидкий пошук', 'Quick search')}
        >
          <div>
            {options.map((o, i) => (
              <button
                key={o.key}
                aria-pressed={i === selected}
                onClick={() => choose(i)}
              >
                <img src={o.icon} alt="" width="110" height="110" />
                {o.text}
              </button>
            ))}
          </div>
          <label>
            {w('Чек до', 'Up to')} <b>{bill} ₴</b>
            <input
              type="range"
              min="50"
              max="1000"
              step="50"
              value={bill}
              onChange={(e) => set(e.target.valueAsNumber)}
            />
          </label>
          <a href={href}>
            {w('Знайти на карті', 'Find on map')}
            <ArrowRight />
          </a>
        </section>
      </section>
      <section className="intro-map-story">
        <div>
          <span>{w('Пошук наживо', 'Live search')}</span>
          <h2>
            {options[selected].text} · {w('до', 'up to')} {bill} ₴
          </h2>
          <p>
            {w(
              'Відкрийте карту, виберіть позначку або перегортайте заклади за вашим бюджетом.',
              'Open the map and select a pin or browse venues within your budget.',
            )}
          </p>
          {preview && (
            <fieldset className="intro-distance">
              <legend>
                {w('Від центру Житомира', 'From central Zhytomyr')}
              </legend>
              {[0, 1000, 2000, 5000].map((m) => (
                <button
                  key={m}
                  aria-pressed={radius === m}
                  onClick={() => setRadius(m)}
                >
                  {m ? m / 1000 + w(' км', ' km') : w('Усе місто', 'Citywide')}
                </button>
              ))}
            </fieldset>
          )}
          <button
            className="intro-test"
            onClick={() => show(!preview)}
            aria-expanded={preview}
          >
            {preview
              ? w('Згорнути карту', 'Close map')
              : w('Спробувати тут', 'Try here')}{' '}
            <MapPin size={18} />
          </button>
        </div>
        {preview ? (
          <Preview
            radius={radius}
            category={options[selected].key}
            bill={bill}
            href={href}
          />
        ) : (
          <div className="intro-art" aria-hidden="true">
            <img key={selected} src={options[selected].icon} alt="" />
          </div>
        )}
      </section>
      <section className="intro-read">
        <div>
          <h2>{w('Меню, ціни й маршрут', 'Menus, prices and directions')}</h2>
          <p>
            {w(
              'Виберіть кухню, перевірте склад страв і порівняйте варіанти поруч. Обрані місця збережіть на потім.',
              'Pick a cuisine, check ingredients and compare nearby options. Save your favourites for later.',
            )}
          </p>
          <a href="/zhytomyr">
            {w('Меню Житомира', 'Zhytomyr menus')}
            <ArrowUpRight />
          </a>
          <br />
          <h3>{w('Маєте заклад у Житомирі?', 'Run a venue in Zhytomyr?')}</h3>
          <p>
            {w(
              'Запропонуйте нове місце для перевірки або подайте заявку на керування опублікованою сторінкою.',
              'Suggest a new listing for review or request access to an existing page.',
            )}
          </p>
          <Report />
          {staffPortals && (
            <a href="/owner/places">
              {w('Для власників закладів', 'For venue owners')}
              <ArrowUpRight />
            </a>
          )}
          {(!!document.querySelector('meta[name=fynway-share]') ||
            !['localhost', '127.0.0.1', '[::1]'].includes(
              location.hostname,
            )) && (
            <img
              loading="lazy"
              width="124"
              height="124"
              src="/app-qr.svg"
              alt={w('QR-код для відкриття Fynway', 'Scan to open Fynway')}
            />
          )}
        </div>
        <div>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
