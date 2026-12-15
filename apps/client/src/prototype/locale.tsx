import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

const uk = {
  closed: 'Зачинено',
  route: 'Маршрут у Google Maps',
  siteLink: 'Сайт закладу',
  schedule: 'Графік роботи',
  noPlace: 'Заклад недоступний',
  nextDay: 'наступного дня',
  away: 'по прямій',
  profileCheck: 'Дані перевірено',
  sectionList: 'Розділи меню',
  menuPhoto: 'Ілюстрація меню',
  nearbyGroup: 'Заклади поруч',
  backList: 'До каталогу',
  loadMore: 'Показати ще',
  changed: 'Каталог оновився. Показуємо першу сторінку.',
  crosshair: 'Обрати центр карти',
  offlineMap: 'Фон карти недоступний. Точки залишаються на карті.',
  charts: 'Графік у картці',
  missingPin: 'Цей заклад відсутній серед завантажених результатів.',
  previewMode:
    'Заклади, адреси, ціни й фото ілюстративні. Відстані обчислено за умовними координатами.',
  apiIssue: 'Не вдалося завантажити дані',
  offlineNet: 'Перевірте підключення до мережі.',
  dataFail: 'Дані тимчасово недоступні',
  lat: 'Широта',
  lng: 'Довгота',
  locate: 'Визначити моє місце',
  locating: 'Визначаємо місце…',
  wrongPoint: 'Вкажіть широту від −90 до 90 та довготу від −180 до 180.',
  gpsError: 'Не вдалося визначити місце. Введіть координати вручну.',
  gpsTimeout: 'Час очікування вичерпано. Спробуйте ще раз.',
  privacy:
    'Координати потрібні для обчислення відстаней. Після оновлення сторінки точка зникне.',
  chosen: 'Точку обрано',
  inactive: 'Радіус поки не діє. Обрати точку',
  badFilter: 'Некоректні фільтри пропущено',
  missing: 'Такої сторінки немає',
  team: 'Для команди',
  city: 'Житомир',
  normal: 'Звичайний пошук',
  delay: 'Повільне завантаження',
  error: 'Помилка пошуку',
  offline: 'Збій карти',
  denied: 'Відмова в геолокації',
  long: 'Довгий підпис',
  empty: 'Немає результатів',
  bill: 'Середній чек',
  per: 'На одну людину',
  limit: 'Без обмежень',
  cap: 'До',
  unknown: 'Заклади з невідомим чеком приховано',
  radius: 'Відстань',
  straight: 'По прямій від вибраної точки',
  origin: 'Тестова точка O',
  shortOrigin: 'Точка O',
  remove: 'Зняти обмеження',
  pending: 'Для цього радіуса оберіть точку або зніміть обмеження.',
  clear: 'Прибрати точку й радіус',
  noGPS: 'Доступу до геолокації немає. Виберіть точку вручну.',
  apply: 'Застосувати',
  reset: 'Скинути',
  close: 'Закрити',
  more: 'Збільшити',
  less: 'Зменшити',
  saveError: 'Браузер не зберігає мову. Вибір діє лише зараз.',
  filters: 'Фільтри',
  map: 'Карта',
  loading: 'Шукаємо заклади…',
  failed: 'Не вдалося завантажити заклади',
  retry: 'Спробувати ще раз',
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
  unverified: 'Дата перевірки невідома',
  distance: 'від точки O',
  km: 'км',
  m: 'м',
  currency: 'грн',
  simHelp:
    'Відстань рахуємо від тестової точки в центрі Житомира. Вашу геолокацію не запитуємо.',
  demo: 'Прототип',
  shortDemo: 'Демо',
  lab: 'Деморежим',
  mode: 'Заклади, адреси й ціни вигадані. Фото ілюстративні, схема міста умовна. Час у прикладі — 15 грудня, 12:00 за Києвом.',
  title: 'Де поїсти?',
  home: 'Чого хочеться?',
  intro: 'Оберіть категорію або перегляньте всі заклади.',
  browse: 'Усі заклади',
  submit: 'Показати на карті',
  returnHome: 'Змінити пошук',
  swipe: 'Розгорнути картку',
  noPhoto: 'Без фото',
  all: 'Усі',
  lead: 'Змініть запит або зніміть обмеження.',
  list: 'Список',
  table: 'Таблиця',
  search: 'Назва закладу або адреса',
  sim: 'Демонстраційна карта',
  billShort: 'Сер. чек',
  opened: 'Відчинено',
  hourShort: 'Графік невідомий',
  byName: 'За назвою',
  byBill: 'За чеком',
  byRange: 'За відстанню',
  sort: 'Сортування',
  standard: 'За замовчуванням',
  address: 'Адреса',
  status: 'Години роботи',
  copy: 'Скопіювати адресу',
  copied: 'Адресу скопійовано',
  copyError: 'Не вдалося скопіювати. Виділіть адресу вручну.',
  zoomIn: 'Наблизити',
  zoomOut: 'Віддалити',
  center: 'Показати всю карту',
  language: 'Мова',
  conditions: 'Сценарій',
  moreInfo: 'Про заклад',
  location: 'Точка відліку',
  view: 'Вигляд результатів',
  retryInfo: 'Спробуйте ще раз. Ми зберегли ваші фільтри.',
  longTitle: 'Кав’ярня зі свіжою випічкою та сніданками на літній терасі',
  noMenuHelp: 'Заходьте пізніше, щоб переглянути страви й ціни.',
  choose: 'Обрати точку',
  use: 'Обрати тестову точку O',
  none: 'Нічого не знайшли',
  place: 'Заклад',
  openMenu: 'Переглянути меню',
  query: 'Пошуковий запит',
};
const en: typeof uk = {
  closed: 'Closed',
  route: 'Directions in Google Maps',
  siteLink: 'Visit website',
  schedule: 'Weekly hours',
  noPlace: 'Place unavailable',
  nextDay: 'next day',
  away: 'in a straight line',
  profileCheck: 'Profile checked',
  sectionList: 'Menu sections',
  menuPhoto: 'Illustrative menu',
  nearbyGroup: 'Places nearby',
  backList: 'Browse places',
  loadMore: 'Load more',
  changed: 'Catalogue changed. Showing the first page.',
  crosshair: 'Use map centre',
  offlineMap: 'Basemap unavailable. Pins remain visible.',
  charts: 'See hours',
  missingPin: 'This place is outside the loaded results.',
  previewMode:
    'Places, addresses, prices and photos are illustrative. Distances use fictional coordinates.',
  apiIssue: 'Could not load data',
  offlineNet: 'You are offline. Check your connection.',
  dataFail: 'Data temporarily unavailable',
  lat: 'Latitude',
  lng: 'Longitude',
  locate: 'Use my location',
  locating: 'Locating…',
  wrongPoint: 'Use latitude from −90 to 90 and longitude from −180 to 180.',
  gpsError: 'Location unavailable. Enter coordinates manually.',
  gpsTimeout: 'Location timed out. Try again.',
  privacy:
    'Coordinates are used to calculate distances. Reloading clears your point.',
  chosen: 'Point set',
  inactive: 'Radius paused. Choose a point',
  badFilter: 'Invalid filters skipped',
  missing: 'Page not found',
  team: 'Team workspace',
  city: 'Zhytomyr',
  normal: 'Normal search',
  delay: 'Slow loading',
  error: 'Search error',
  offline: 'Map failure',
  denied: 'Location denied',
  long: 'Long label',
  empty: 'Empty results',
  bill: 'Average bill',
  per: 'Estimated per person',
  limit: 'No limit',
  cap: 'Up to',
  unknown: 'Places with an unknown bill are hidden',
  radius: 'Distance',
  straight: 'Straight line from your chosen point',
  origin: 'Test point O',
  shortOrigin: 'Point O',
  remove: 'Remove limit',
  pending: 'Choose a point for this radius or remove the limit.',
  clear: 'Clear point and radius',
  noGPS: 'Location access denied. Choose a point manually.',
  apply: 'Apply',
  reset: 'Reset',
  close: 'Close',
  more: 'Increase',
  less: 'Decrease',
  saveError: 'Storage is unavailable. Language applies for this visit only.',
  filters: 'Filters',
  map: 'Map',
  loading: 'Finding places…',
  failed: 'Could not load places',
  retry: 'Try again',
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
  unverified: 'Review date unknown',
  distance: 'from point O',
  km: 'km',
  m: 'm',
  currency: 'UAH',
  simHelp:
    'Only a test point is available. Your device location is never used.',
  demo: 'Prototype',
  shortDemo: 'Demo',
  lab: 'Demo mode',
  mode: 'Fictional places, addresses and prices. Photos are illustrative, the map is simulated. Demo time is 15 December at noon in Kyiv.',
  title: 'Where to eat?',
  home: 'What sounds good?',
  intro: 'Pick a category or explore all places.',
  browse: 'All places',
  submit: 'Show on map',
  returnHome: 'Edit search',
  swipe: 'Expand place card',
  noPhoto: 'No photo',
  all: 'All',
  lead: 'Try another search or remove some filters.',
  list: 'List',
  table: 'Table',
  search: 'Search by name or address',
  sim: 'Simulated map',
  billShort: 'Avg. bill',
  opened: 'Open',
  hourShort: 'Hours unknown',
  byName: 'Name',
  byBill: 'Average bill',
  byRange: 'Distance',
  sort: 'Sort',
  standard: 'Default order',
  address: 'Address',
  status: 'Opening hours',
  copy: 'Copy address',
  copied: 'Address copied',
  copyError: 'Copy failed. Select the address manually.',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  center: 'Fit map',
  language: 'Language',
  conditions: 'Scenario',
  moreInfo: 'About',
  location: 'Starting point',
  view: 'Results view',
  retryInfo: 'Try again. Your filters are saved.',
  longTitle:
    'A neighbourhood café with fresh pastries and breakfast on the summer terrace',
  noMenuHelp: 'Check back later for dishes and prices.',
  choose: 'Choose a point',
  use: 'Choose test point O',
  none: 'No matches found',
  place: 'Place',
  openMenu: 'View menu',
  query: 'Search query',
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
document.documentElement.lang = read();
const Lang = createContext<{ lang: Language; change: (v: Language) => void }>({
  lang: 'uk',
  change: () => {},
});
export function Locale({ children }: { children: ReactNode }) {
  const [lang, change] = useState(read);
  const [warning, setWarning] = useState(false);
  useEffect(() => {
    document.documentElement.lang = lang;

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
export function Switch() {
  const { lang, change, t } = useCopy();
  return (
    <div className="switch" role="group" aria-label={t.language}>
      {(['uk', 'en'] as const).map((v) => (
        <button
          key={v}
          lang={v}
          aria-label={v === 'uk' ? 'Українська' : 'English'}
          aria-pressed={v === lang}
          onClick={() => change(v)}
        >
          {v.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
