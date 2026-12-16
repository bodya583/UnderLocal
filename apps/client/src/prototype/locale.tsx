import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

const uk = {
  cloudSaved: 'Збережено в профілі',
  mergedSaved: 'Список оновлено',
  signedOut: 'Ви вийшли з профілю',
  deletedGuest: 'Профіль видалено',
  syncConflict:
    'Обране змінилося на іншому пристрої. Перевірте список перед повторною дією.',
  syncFailed: 'Не вдалося зберегти зміни. Повторіть, коли з’явиться зв’язок.',
  serverLimit: 'У профілі вже 100 закладів. Приберіть один, щоб продовжити.',
  lostSession: 'Сеанс завершено. Увійдіть знову.',
  missingSaved: 'Заклад уже недоступний. Перевірте список.',
  guestAuthFailed: 'Перевірте логін і пароль.',
  guestTaken: 'Логін уже зайнятий. Виберіть інший.',
  guestWait: 'Забагато спроб. Спробуйте пізніше.',
  guestInvalid: 'Перевірте довжину пароля й формат логіна.',
  guestUnavailable: 'Профіль тимчасово недоступний. Пошук працює без входу.',
  profileTitle: 'Профіль гостя',
  logGuest: 'Увійти',
  createGuest: 'Створити профіль',
  guestLogin: 'Логін',
  guestPassword: 'Пароль',
  guestRules: '4–48 латинських літер, цифр, дефісів або підкреслень.',
  passRules: 'Від 15 до 128 символів.',
  guestDemo: 'Демоверсія. Виберіть вигаданий логін та окремий пароль.',
  guestBenefit:
    'Зберігайте до 100 закладів і відкривайте їх з інших пристроїв.',
  guestCap: 'Зберегти четвертий заклад?',
  guestMore: 'Більше місця для улюбленого',
  guestSignup: 'Створити профіль гостя',
  guestForgot: 'Забули пароль?',
  recoverInfo:
    'Зверніться до адміністратора демоверсії. Після перевірки він призначить новий пароль і закриє попередні сеанси. Нікому не передавайте свій пароль.',
  guestExit: 'Вийти з профілю',
  guestDelete: 'Видалити профіль',
  deleteInfo:
    'Профіль та його обране буде видалено з усіх пристроїв. Локальний список цього браузера залишиться. Введіть пароль для підтвердження.',
  guestDevice: 'На цьому пристрої',
  guestCloud: 'У профілі',
  guestMerge: 'Перенести в профіль?',
  guestReview: 'Порівняти списки',
  guestImport: 'Додати вибрані',
  guestSkip: 'Пропустити',
  guestLeave: 'Локальне обране залишиться в цьому браузері після виходу.',
  onlyLocal: 'Лише у браузері',
  onlyCloud: 'Лише у профілі',
  bothSaved: 'В обох списках',
  noSeparate: 'Немає окремих записів',
  removedBefore:
    'Видалено раніше. Щоб повернути заклад, натисніть сердечко в каталозі.',
  guestNew: 'Ви хотіли зберегти',
  syncProfile: 'Обране синхронізується між пристроями після входу.',
  confirmCloud:
    'Обране профілю буде очищено на всіх пристроях. Локальні записи збережуться.',
  guestOffline: 'Немає зв’язку з профілем. Дані можуть бути застарілі.',
  guestCancel: 'Скасувати',
  guestExtra: 'До 3 закладів у цьому браузері. Більше — у профілі.',
  guestSync: 'Вхід і синхронізація',
  saved: 'Обране',
  toSaved: 'Відкрити обране',
  bookmark: 'Додати в обране',
  unbookmark: 'Прибрати з обраного',
  addedHere: 'Збережено в цьому браузері',
  removedHere: 'Прибрано з обраного',
  clearedHere: 'Обране очищено',
  restoredHere: 'Обране відновлено',
  savedLimit: 'В обраному вже 3 заклади. Приберіть один, щоб додати інший.',
  listUpdated: 'Список змінився в іншій вкладці. Перевірте його ще раз.',
  tempSaved:
    'Зміни діють лише до перезавантаження цієї сторінки. Перевірте доступ до сховища браузера.',
  tempAdd: 'Додано на час цього перегляду',
  brokenSaved:
    'Не вдалося прочитати частину обраного. Наступна зміна збереже лише доступні записи.',
  onlyHere:
    'Список зберігається лише в цьому браузері. Для перегляду закладів потрібен інтернет.',
  undoSaved: 'Повернути',
  clearSaved: 'Очистити список',
  confirmSaved: 'Очистити обране?',
  confirmInfo:
    'Усі заклади зникнуть з обраного в цьому браузері. Мова й налаштування пошуку залишаться.',
  keepSaved: 'Залишити',
  savedEmpty: 'Куди хочеться повернутися?',
  saveHint: 'Натисніть сердечко біля закладу, щоб швидко знайти його меню тут.',
  browseSaved: 'Знайти заклади',
  removedVenue: 'Цього закладу вже немає в каталозі.',
  savedFailed: 'Не вдалося завантажити заклад',
  savedRetry:
    'Запис залишився в обраному. Перевірте з’єднання та спробуйте ще раз.',
  loadingSaved: 'Завантажуємо заклад',
  newHere: 'Додано в обране',
  clearNow: 'Очистити',
  forPlace: 'Для закладів',
  digitalMenu: 'Меню зі стравами',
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
  offlineMap: 'Не вдалося завантажити карту.',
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
    'Координати потрібні для обчислення відстаней. Після оновлення сторінки точка зникне. Постачальник карти бачить ділянку, яку ви переглядаєте.',
  chosen: 'Точку обрано',
  inactive: 'Радіус поки не діє. Обрати точку',
  badFilter: 'Некоректні фільтри пропущено',
  missing: 'Такої сторінки немає',
  team: 'Для команди',
  city: 'Житомир',
  error: 'Помилка пошуку',
  fromBill: 'Від',
  dragRadar: 'Тягніть від центра до краю · до 5 км',
  settings: 'Налаштування',
  quick: 'Швидкий пошук',
  shortSearch: 'Пошук закладів',
  onMap: 'Обрати на карті',
  setPoint: 'Вибрати цю точку',

  bill: 'Середній чек',
  per: 'На одну людину',
  limit: 'Без обмежень',
  cap: 'До',
  unknown: 'Заклади з невідомим чеком приховано',
  radius: 'Відстань',
  straight: 'По прямій від вибраної точки',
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
  zone: 'за Києвом',
  noHours: 'Години роботи невідомі',
  original: 'Мова оригіналу — українська',
  image: 'Фото меню',
  unverified: 'Дата перевірки невідома',
  km: 'км',
  m: 'м',
  currency: 'грн',
  shortDemo: 'Демо',
  lab: 'Деморежим',
  title: 'Де поїсти?',
  home: 'Чого хочеться?',
  intro: 'Можна вибрати кілька варіантів.',
  nextStep: 'Далі',
  budgetTitle: 'Який бюджет?',
  radiusTitle: 'Як далеко?',
  stepLabel: 'Крок',
  budgetNote: 'Середній чек на одну людину · крок 50 грн',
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
  mapControls:
    'Переміщайте карту стрілками, змінюйте масштаб клавішами + та −.',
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
  fromBill: 'From',
  dragRadar: 'Drag from the centre outwards · up to 5 km',
  settings: 'Settings',
  quick: 'Quick search',
  shortSearch: 'Find places',
  onMap: 'Pick on map',
  setPoint: 'Use this point',

  cloudSaved: 'Saved to profile',
  mergedSaved: 'List updated',
  signedOut: 'Signed out',
  deletedGuest: 'Profile deleted',
  syncConflict:
    'Saved places changed on another device. Review the list before trying again.',
  syncFailed: 'Changes were not saved. Retry when connected.',
  serverLimit: 'Your profile has 100 places. Remove one to continue.',
  lostSession: 'Session ended. Sign in again.',
  missingSaved: 'A place is unavailable. Review the list.',
  guestAuthFailed: 'Check your login and password.',
  guestTaken: 'Login taken. Choose a different one.',
  guestWait: 'Too many attempts. Try again later.',
  guestInvalid: 'Check your password length and login format.',
  guestUnavailable:
    'Profiles are temporarily unavailable. You can still browse.',
  profileTitle: 'Guest profile',
  logGuest: 'Sign in',
  createGuest: 'Create profile',
  guestLogin: 'Login',
  guestPassword: 'Password',
  guestRules: '4–48 Latin letters, numbers, hyphens or underscores.',
  passRules: '15–128 characters.',
  guestDemo: 'Demo only. Choose a fictional login and a unique password.',
  guestBenefit: 'Save up to 100 places and access them on other devices.',
  guestCap: 'Save a fourth place?',
  guestMore: 'More room for favourites',
  guestSignup: 'Create guest profile',
  guestForgot: 'Forgot your password?',
  recoverInfo:
    'Contact the demo administrator. After verification they can reset your password and close earlier sessions. Never share your password.',
  guestExit: 'Sign out',
  guestDelete: 'Delete profile',
  deleteInfo:
    'Your profile and synced saves will be deleted on all devices. This browser’s local list will remain. Enter your password to confirm.',
  guestDevice: 'On this device',
  guestCloud: 'In your profile',
  guestMerge: 'Copy to your profile?',
  guestReview: 'Compare lists',
  guestImport: 'Add selected',
  guestSkip: 'Skip',
  guestLeave: 'Local saves stay in this browser after sign-out.',
  onlyLocal: 'Browser only',
  onlyCloud: 'Profile only',
  bothSaved: 'In both lists',
  noSeparate: 'No separate entries',
  removedBefore:
    'Removed previously. Use the heart in the catalogue to save again.',
  guestNew: 'You tried to save',
  syncProfile: 'Your saves sync across signed-in devices.',
  confirmCloud:
    'This clears your profile saves on all devices. Your browser list stays intact.',
  guestOffline: 'Cannot reach your profile. The list may be out of date.',
  guestCancel: 'Cancel',
  guestExtra: 'Up to 3 places in this browser. Save more with a profile.',
  guestSync: 'Sign in and sync',
  saved: 'Saved',
  toSaved: 'View saved places',
  bookmark: 'Save place',
  unbookmark: 'Remove from saved',
  addedHere: 'Saved in this browser',
  removedHere: 'Removed from saved',
  clearedHere: 'Saved list cleared',
  restoredHere: 'Saved list restored',
  savedLimit: 'You have 3 saved places. Remove one to add another.',
  listUpdated: 'The list changed in another tab. Check it again.',
  tempSaved:
    'Changes last only until this page reloads. Check browser storage access.',
  tempAdd: 'Saved for this visit',
  brokenSaved:
    'Some saved data could not be read. Your next change will keep only valid entries.',
  onlyHere:
    'Your list stays in this browser. An internet connection is needed to see venue details.',
  undoSaved: 'Undo',
  clearSaved: 'Clear list',
  confirmSaved: 'Clear saved places?',
  confirmInfo:
    'All saved places will be removed from this browser. Your language and search settings will stay the same.',
  keepSaved: 'Keep list',
  savedEmpty: 'Where would you go again?',
  saveHint: 'Tap the heart beside a place to find its menu here next time.',
  browseSaved: 'Find places',
  removedVenue: 'This place is no longer in the catalogue.',
  savedFailed: 'Could not load this place',
  savedRetry: 'Still saved. Check your connection and try again.',
  loadingSaved: 'Loading place',
  newHere: 'Added to saved',
  clearNow: 'Clear',
  forPlace: 'For venues',
  digitalMenu: 'Itemised menu',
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
  offlineMap: 'Could not load the map.',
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
    'Coordinates are used to calculate distances. Reloading clears your point. The map provider sees the area in view.',
  chosen: 'Point set',
  inactive: 'Radius paused. Choose a point',
  badFilter: 'Invalid filters skipped',
  missing: 'Page not found',
  team: 'Team workspace',
  city: 'Zhytomyr',
  error: 'Search error',
  bill: 'Average bill',
  per: 'Estimated per person',
  limit: 'No limit',
  cap: 'Up to',
  unknown: 'Places with an unknown bill are hidden',
  radius: 'Distance',
  straight: 'Straight line from your chosen point',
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
  zone: 'Kyiv time',
  noHours: 'Opening hours unknown',
  original: 'Original language — Ukrainian',
  image: 'Menu photo',
  unverified: 'Review date unknown',
  km: 'km',
  m: 'm',
  currency: 'UAH',
  shortDemo: 'Demo',
  lab: 'Demo mode',
  title: 'Where to eat?',
  home: 'What sounds good?',
  intro: 'Choose as many as you like.',
  nextStep: 'Next',
  budgetTitle: 'Your budget?',
  radiusTitle: 'How far?',
  stepLabel: 'Step',
  budgetNote: 'Average bill per person · UAH 50 steps',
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
  mapControls: 'Use arrow keys to move the map and + or − to zoom.',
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
