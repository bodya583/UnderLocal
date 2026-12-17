import type { Venue } from '@underlocal/contracts';

// Категорії та групи фільтрів дослівно з codex/fynway-mvp
// (packages/contracts/src/search.ts і features.ts). Наш сервер повертає
// довільні теги, тому кожен пункт має шаблон, за яким ми шукаємо його в тегах.

export const categories = [
  { key: 'coffee', label: 'Кава', match: /кав/ },
  {
    key: 'lunch',
    label: 'Обід',
    match: /обід|кухня|вареник|деруни|бістро|ресторан|суп|борщ/,
  },
  {
    key: 'dessert',
    label: 'Десерти',
    match: /десерт|випіч|кондитер|шоколад|круасан|торт|морозив/,
  },
  { key: 'breakfast', label: 'Сніданки', match: /сніданк|бранч/ },
  {
    key: 'fastfood',
    label: 'Фастфуд',
    match: /фастфуд|бургер|піц|шаурм|хот-дог/,
  },
] as const;
export type CategoryKey = (typeof categories)[number]['key'];

type Opt = { key: string; uk: string; match: RegExp };
const o = (key: string, uk: string, match: RegExp): Opt => ({ key, uk, match });

export const groups = [
  {
    id: 'cuisine',
    uk: 'Кухня',
    options: [
      o('ukrainian', 'Українська', /українськ|вареник|деруни|борщ/),
      o('italian', 'Італійська', /італ/),
      o('japanese', 'Японська', /япон/),
      o('georgian', 'Грузинська', /грузин/),
      o('french', 'Французька', /француз/),
      o('asian', 'Азійська', /азій/),
      o('european', 'Європейська', /європ/),
      o('american', 'Американська', /американ/),
      o('mexican', 'Мексиканська', /мексик/),
      o('turkish', 'Турецька', /турец/),
      o('indian', 'Індійська', /індій/),
      o('chinese', 'Китайська', /китай/),
      o('korean', 'Корейська', /корей/),
      o('thai', 'Тайська', /тайськ/),
      o('mediterranean', 'Середземноморська', /середземн/),
      o('middleEastern', 'Близькосхідна', /близькосх/),
    ],
  },
  {
    id: 'diet',
    uk: 'Харчування',
    options: [
      o('vegetarian', 'Вегетаріанські страви', /вегетар/),
      o('vegan', 'Веганські страви', /веган/),
      o('meat', 'Страви з м’ясом', /м.яс/),
      o('fish', 'Риба й морепродукти', /риб|морепрод/),
      o('halal', 'Халяль', /халял/),
      o('kidsMenu', 'Дитяче меню', /дитяче меню/),
    ],
  },
  {
    id: 'ingredients',
    uk: 'Склад і алергени',
    options: [
      o('lactoseFree', 'Без лактози', /без лактоз/),
      o('dairyFree', 'Без молочних продуктів', /без молоч/),
      o('glutenFree', 'Без глютену', /без глютен/),
      o('eggFree', 'Без яєць', /без яєць/),
      o('nutFree', 'Без горіхів', /без горіх/),
      o('peanutFree', 'Без арахісу', /без арахіс/),
      o('soyFree', 'Без сої', /без сої/),
      o('sesameFree', 'Без кунжуту', /без кунжут/),
      o('fishFree', 'Без риби', /без риби/),
      o('shellfishFree', 'Без ракоподібних', /без ракопод/),
      o('sugarFree', 'Без доданого цукру', /без цукр|без доданого цукр/),
      o('lfMilk', 'Безлактозне молоко', /безлактозне молоко/),
      o('lfCream', 'Безлактозні вершки', /безлактозні вершки/),
      o('oat', 'Вівсяне молоко', /вівсян/),
      o('almond', 'Мигдальне молоко', /мигдал/),
      o('coconut', 'Кокосове молоко', /кокос/),
      o('soy', 'Соєве молоко', /соєве/),
      o('regular', 'Коров’яче молоко', /коров.яче/),
    ],
  },
  {
    id: 'food',
    uk: 'Страви',
    options: [
      o('pizza', 'Піца', /піц/),
      o('pasta', 'Паста', /паст/),
      o('sushi', 'Суші й роли', /суші|рол/),
      o('burgers', 'Бургери', /бургер/),
      o('salads', 'Салати', /салат/),
      o('soups', 'Супи', /суп|борщ/),
      o('grill', 'Гриль', /гриль/),
      o('bakery', 'Випічка', /випіч|круасан|пекарн/),
      o('sandwich', 'Сендвічі', /сендвіч|сендвич/),
      o('cake', 'Торти', /торт|чізкейк/),
      o('iceCream', 'Морозиво', /морозив/),
      o('allDay', 'Сніданки весь день', /сніданк/),
    ],
  },
  {
    id: 'drinks',
    uk: 'Напої',
    options: [
      o('coffeeDrink', 'Кава', /^кава$|кав.ярн|кава/),
      o('specialty', 'Спешелті-кава', /спешелті/),
      o('filter', 'Фільтр-кава', /фільтр/),
      o('decaf', 'Кава без кофеїну', /без кофеїн/),
      o('matcha', 'Матча', /матч/),
      o('tea', 'Чай', /чай/),
      o('lemonade', 'Лимонади', /лимонад/),
      o('cocktails', 'Коктейлі', /коктейл/),
      o('wine', 'Вино', /вин(о|а)\b|винн/),
    ],
  },
  {
    id: 'service',
    uk: 'Як замовити',
    options: [
      o('takeaway', 'Із собою', /із собою|навиніс/),
      o('delivery', 'Доставка', /доставк/),
      o('booking', 'Бронювання столика', /бронюв/),
      o('card', 'Оплата карткою', /карткою|оплата карт/),
      o('preorder', 'Передзамовлення', /передзамов/),
    ],
  },
  {
    id: 'space',
    uk: 'У закладі',
    options: [
      o('terrace', 'Тераса', /терас/),
      o('wifi', 'Wi-Fi', /wi-?fi|вай-?фай/),
      o('sockets', 'Розетки', /розетк/),
      o('power', 'Резервне живлення', /генератор|живлен/),
      o('pets', 'З тваринами', /собак|тварин|pet/),
      o('stepFree', 'Вхід без сходинок', /сходин|пандус/),
      o('parking', 'Паркування', /парков/),
      o('play', 'Дитяча зона', /дитяча зона|дитяча кімнат/),
      o('quiet', 'Тихий зал', /тихий/),
    ],
  },
] as const;
export type GroupId = (typeof groups)[number]['id'];

// Межі бюджету для розділу «Бюджет і відстань».
export const budgets = [200, 300, 400, 600] as const;

export interface Filters {
  category: CategoryKey | null;
  include: string[];
  exclude: string[];
  billMax: number | null;
}
export const noFilters: Filters = {
  category: null,
  include: [],
  exclude: [],
  billMax: null,
};

const allOptions: Opt[] = groups.flatMap((g) => g.options as readonly Opt[]);
const cuisineKeys = new Set<string>(groups[0].options.map((x) => x.key));
export const optionLabel = (key: string) =>
  allOptions.find((x) => x.key === key)?.uk ?? key;

export function featuresOf(venue: Venue): Set<string> {
  const tags = venue.tags.map((t) => t.toLowerCase());
  return new Set(
    allOptions
      .filter((opt) => tags.some((t) => opt.match.test(t)))
      .map((opt) => opt.key),
  );
}

export function inCategory(venue: Venue, category: CategoryKey | null) {
  const cat = categories.find((c) => c.key === category);
  return !cat || venue.tags.some((t) => cat.match.test(t.toLowerCase()));
}

export function inBudget(venue: Venue, billMax: number | null) {
  if (billMax === null) return true;
  const price = venue.checkMax ?? venue.checkMin;
  return price !== null && price <= billMax;
}

// Як у Fynway: кухні — будь-яка з вибраних, решта «Хочу» — усі разом,
// «Виключити» — жодної.
export function matches(venue: Venue, f: Filters) {
  if (!inCategory(venue, f.category) || !inBudget(venue, f.billMax))
    return false;
  const own = featuresOf(venue);
  const cuisines = f.include.filter((k) => cuisineKeys.has(k));
  if (cuisines.length && !cuisines.some((k) => own.has(k))) return false;
  if (!f.include.every((k) => cuisineKeys.has(k) || own.has(k))) return false;
  return !f.exclude.some((k) => own.has(k));
}

export const filterCount = (f: Filters) =>
  (f.category ? 1 : 0) +
  (f.billMax ? 1 : 0) +
  f.include.length +
  f.exclude.length;
