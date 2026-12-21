import { useState } from 'react';
import { ArrowUpRight, ArrowRight, MapPin, Plus } from 'lucide-react';
import { Brand } from './Brand';
import { useCopy } from './prototype/locale';
import { staffPortals } from './Suggestions';
import cup from './prototype/coffee.svg';
import lunch from './prototype/lunch.svg';
import cake from './prototype/dessert.svg';
import './about.css';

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
  const faq = [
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
          <a
            href={
              '/explore?view=map&category=' +
              options[selected].key +
              '&averageBillMaxMinor=' +
              bill * 100
            }
          >
            {w('Знайти на карті', 'Find on map')}
            <ArrowRight />
          </a>
        </section>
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
          {staffPortals && (
            <a href="/owner/places">
              {w('Для власників закладів', 'For venue owners')}
              <ArrowUpRight />
            </a>
          )}
          {!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && (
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
