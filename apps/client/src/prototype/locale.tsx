import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Text } from '@underlocal/contracts/fynway';
const uk = {
  city: 'Житомир',
  demo: 'Прототип · тестові дані',
  lab: 'Сценарії прототипу',
  normal: 'Звичайний пошук',
  delay: 'Повільне завантаження',
  error: 'Помилка пошуку',
  offline: 'Збій карти',
  denied: 'Відмова в геолокації',
  long: 'Довгий підпис',
  empty: 'Немає результатів',
  title: 'Чого хочеться?',
  lead: 'Оберіть категорію або шукайте серед усіх закладів.',
  all: 'Усі заклади',
  bill: 'Середній чек',
  per: 'Орієнтовно на одну людину',
  limit: 'Без обмежень',
  cap: 'До',
  unknown: 'Заклади з невідомим чеком приховано',
  radius: 'Відстань',
  straight: 'По прямій від вибраної точки',
  choose: 'Обрати точку',
  origin: 'Тестова точка O',
  remove: 'Зняти обмеження',
  point: 'Виберіть точку відліку',
  pending: 'Для цього радіуса оберіть точку або зніміть обмеження.',
  use: 'Обрати тестову точку O',
  clear: 'Прибрати точку й радіус',
  noGPS: 'Доступу до геолокації немає. Виберіть точку вручну.',
  sim: 'Умовна карта',
  show: 'Показати на карті',
  apply: 'Застосувати',
  cancel: 'Скасувати',
  reset: 'Скинути',
  close: 'Закрити',
  more: 'Збільшити',
  less: 'Зменшити',
  saveError: 'Браузер не зберігає мову. Вибір діє лише зараз.',
  results: 'Заклади',
  filters: 'Фільтри',
  map: 'Карта',
  list: 'Список',
  home: 'Швидкий пошук',
  search: 'Назва або адреса',
  loading: 'Шукаємо заклади…',
  failed: 'Не вдалося завантажити заклади',
  retry: 'Спробувати ще раз',
  none: 'За цими умовами закладів немає',
  mapFail: 'Карта недоступна. Список працює.',
  resetAll: 'Скинути фільтри',
  overlap: 'Заклади в одній точці',
  details: 'Деталі',
  menu: 'Меню',
  unknownBill: 'Чек невідомий',
  noMenu: 'Меню ще не додано',
  stale: 'Ціни могли змінитися',
  noPrice: 'Ціну не вказано',
  checked: 'Перевірено',
  back: 'Назад',
  temporary: 'Тимчасово зачинено',
  hours: 'Пн–Пт 09:00–18:00 · Сб–Нд зачинено',
  zone: 'за Києвом',
  noHours: 'Години роботи невідомі',
  original: 'Мова оригіналу — українська',
  image: 'Фото меню',
  from: 'Від точки O',
  place: 'Заклад',
  today: 'Демонстраційний час',
  unverified: 'Дата перевірки невідома',
  same: 'У цій точці',
  distance: 'від точки O',
  km: 'км',
  m: 'м',
  currency: 'грн',
  selected: 'Вибрано',
  longTitle: 'Назва з дуже довгим уточненням для перевірки перенесення рядків',
  mode: 'Виберіть умови для наступного пошуку',
  simHelp:
    'У прототипі доступна лише тестова точка. Місцеположення пристрою не використовується.',
  set: 'Обрано',
  noPoint: 'Точку не обрано',
};
const en: typeof uk = {
  city: 'Zhytomyr',
  demo: 'Prototype · test data',
  lab: 'Prototype scenarios',
  normal: 'Normal search',
  delay: 'Slow loading',
  error: 'Search error',
  offline: 'Map failure',
  denied: 'Location denied',
  long: 'Long label',
  empty: 'Empty results',
  title: 'What are you in the mood for?',
  lead: 'Choose a category or search all places.',
  all: 'Browse all places',
  bill: 'Average bill',
  per: 'Estimated per person',
  limit: 'No limit',
  cap: 'Up to',
  unknown: 'Places with an unknown bill are hidden',
  radius: 'Distance',
  straight: 'Straight line from your chosen point',
  choose: 'Choose a point',
  origin: 'Test point O',
  remove: 'Remove limit',
  point: 'Choose a starting point',
  pending: 'Choose a point for this radius or remove the limit.',
  use: 'Choose test point O',
  clear: 'Clear point and radius',
  noGPS: 'Location access denied. Choose a point manually.',
  sim: 'Simulated map',
  show: 'Show on map',
  apply: 'Apply',
  cancel: 'Cancel',
  reset: 'Reset',
  close: 'Close',
  more: 'Increase',
  less: 'Decrease',
  saveError: 'Storage is unavailable. Language applies for this visit only.',
  results: 'Places',
  filters: 'Filters',
  map: 'Map',
  list: 'List',
  home: 'Quick search',
  search: 'Name or address',
  loading: 'Finding places…',
  failed: 'Could not load places',
  retry: 'Try again',
  none: 'No places match these filters',
  mapFail: 'Map unavailable. The list still works.',
  resetAll: 'Reset filters',
  overlap: 'Places at this point',
  details: 'Details',
  menu: 'Menu',
  unknownBill: 'Average bill unknown',
  noMenu: 'Menu not added yet',
  stale: 'Prices may have changed',
  noPrice: 'Price unavailable',
  checked: 'Checked on',
  back: 'Back',
  temporary: 'Temporarily closed',
  hours: 'Mon–Fri 09:00–18:00 · Sat–Sun closed',
  zone: 'Kyiv time',
  noHours: 'Opening hours unknown',
  original: 'Original language — Ukrainian',
  image: 'Menu photo',
  from: 'From point O',
  place: 'Place',
  today: 'Demo time',
  unverified: 'Review date unknown',
  same: 'At this point',
  distance: 'from point O',
  km: 'km',
  m: 'm',
  currency: 'UAH',
  selected: 'Selected',
  longTitle:
    'An unusually long descriptive label to check text wrapping across multiple lines',
  mode: 'Choose a condition for the next search',
  simHelp:
    'Only a test point is available. Your device location is never used.',
  set: 'Selected',
  noPoint: 'No point selected',
};
type Language = 'uk' | 'en';
const key = 'fynway.locale.v1';
function read(): Language {
  try {
    return localStorage.getItem(key) === 'en' ? 'en' : 'uk';
  } catch {
    return 'uk';
  }
}
const Lang = createContext<{ lang: Language; change: (v: Language) => void }>({
  lang: 'uk',
  change: () => {},
});
export function Locale({ children }: { children: ReactNode }) {
  const [lang, change] = useState(read);
  const [warning, setWarning] = useState(false);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = 'Fynway · ' + (lang === 'uk' ? uk.demo : en.demo);
    try {
      localStorage.setItem(key, lang);
    } catch {
      setWarning(true);
    }
  }, [lang]);
  return (
    <Lang.Provider value={{ lang, change }}>
      {warning && (
        <aside role="status" className="storage">
          {lang === 'uk' ? uk.saveError : en.saveError}
        </aside>
      )}
      {children}
    </Lang.Provider>
  );
}
export function useCopy() {
  const { lang, change } = useContext(Lang);
  const t = lang === 'uk' ? uk : en;
  const locale = lang === 'uk' ? 'uk-UA' : 'en-GB';
  const money = (n: number) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: n % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(n / 100);
  return {
    t,
    lang,
    change,
    price: (n: number) =>
      lang === 'uk' ? money(n) + ' грн' : 'UAH ' + money(n),
    length: (n: number) =>
      n >= 1000
        ? (n / 1000).toLocaleString(locale) + ' ' + t.km
        : n + ' ' + t.m,
    date: (s: string) =>
      new Date(s).toLocaleDateString(locale, {
        timeZone: 'Europe/Kyiv',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    count: (n: number) =>
      n +
      ' ' +
      (lang === 'en'
        ? n === 1
          ? 'place'
          : 'places'
        : ((
            { one: 'заклад', few: 'заклади', many: 'закладів' } as Record<
              string,
              string
            >
          )[new Intl.PluralRules('uk').select(n)] ?? 'закладу')),
  };
}
export function LocalText({ value }: { value: Text }) {
  const { lang } = useCopy();
  return lang !== value.lang && value.translation ? (
    <>{value.translation}</>
  ) : (
    <span lang={value.lang}>{value.original}</span>
  );
}
export function Switch() {
  const { lang, change } = useCopy();
  return (
    <div className="switch">
      {(['uk', 'en'] as const).map((v) => (
        <button
          key={v}
          lang={v}
          aria-label={v === 'uk' ? 'Українська' : 'English'}
          aria-pressed={lang === v}
          onClick={() => change(v)}
        >
          {v.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
