import type { PoolClient } from 'pg';
import { fixtureText as text } from '@underlocal/contracts/demo';
import type { Feature } from '@underlocal/contracts/fynway';
import { saveRevision } from './revision.ts';
type Sample = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  bill: number;
  kind: [string, string];
  features: Feature[];
  categories: string[];
  items: [string, string, number, string, Feature[]][];
};
// Fictional, not business listings. Order matches the 4x4 photo sheet.
const samples: Sample[] = [
  {
    name: 'Глечик',
    address: 'вул. Київська, 16',
    lat: 50.2588,
    lng: 28.6622,
    bill: 235,
    features: [
      'ukrainian',
      'european',
      'kidsMenu',
      'terrace',
      'stepFree',
      'delivery',
    ],
    kind: ['Українська кухня', 'Ukrainian restaurant'],
    categories: ['lunch'],
    items: [
      [
        'Борщ із пампушками',
        'Borscht with garlic rolls',
        132,
        '350 г',
        ['soups', 'meat'],
      ],
      [
        'Вареники з картоплею',
        'Potato dumplings',
        154,
        '280 г',
        ['vegetarian'],
      ],
      [
        'Узвар із сухофруктів',
        'Dried fruit compote',
        54,
        '300 мл',
        ['sugarFree'],
      ],
    ],
  },
  {
    name: 'Помодоро',
    address: 'вул. Лятошинського, 8',
    lat: 50.2563,
    lng: 28.6592,
    bill: 315,
    features: ['italian', 'mediterranean', 'terrace', 'pets', 'delivery'],
    kind: ['Піцерія', 'Pizzeria'],
    categories: ['lunch'],
    items: [
      [
        'Піца «Маргарита»',
        'Margherita pizza',
        245,
        '430 г',
        ['pizza', 'vegetarian'],
      ],
      [
        'Пенне з базиліком і томатами',
        'Tomato and basil penne',
        183,
        '300 г',
        ['pasta', 'vegan', 'vegetarian', 'dairyFree', 'lactoseFree'],
      ],
      ['Лимонад із м’ятою', 'Mint lemonade', 75, '300 мл', ['lemonade']],
    ],
  },
  {
    name: 'Норі',
    address: 'вул. Покровська, 25',
    lat: 50.2661,
    lng: 28.6581,
    bill: 385,
    features: ['japanese', 'asian', 'delivery', 'preorder'],
    kind: ['Суші-бар', 'Sushi bar'],
    categories: ['lunch'],
    items: [
      [
        'Рол із лососем та авокадо',
        'Salmon and avocado roll',
        279,
        '240 г',
        ['sushi', 'fish'],
      ],
      [
        'Рол з огірком',
        'Cucumber roll',
        125,
        '150 г',
        ['sushi', 'vegetarian', 'vegan', 'dairyFree', 'lactoseFree'],
      ],
      ['Зелений чай сенча', 'Sencha', 72, '400 мл', ['tea']],
    ],
  },
  {
    name: 'Двір із лозою',
    address: 'вул. Чуднівська, 19',
    lat: 50.2509,
    lng: 28.6423,
    bill: 320,
    features: ['georgian', 'booking', 'terrace', 'parking', 'kidsMenu'],
    kind: ['Грузинська кухня', 'Georgian restaurant'],
    categories: ['lunch'],
    items: [
      [
        'Хачапурі по-аджарськи',
        'Adjarian khachapuri',
        240,
        '400 г',
        ['bakery', 'vegetarian'],
      ],
      ['Хінкалі з яловичиною', 'Beef khinkali', 178, '300 г', ['meat']],
      ['Тархун', 'Tarragon lemonade', 62, '300 мл', ['lemonade']],
    ],
  },
  {
    name: 'Булка № 8',
    address: 'вул. Хлібна, 32',
    lat: 50.2639,
    lng: 28.6674,
    bill: 225,
    features: ['american', 'delivery', 'wifi', 'sockets', 'power'],
    kind: ['Бургерна', 'Burger bar'],
    categories: ['lunch'],
    items: [
      [
        'Подвійний чізбургер',
        'Double cheeseburger',
        199,
        '320 г',
        ['burgers', 'meat'],
      ],
      [
        'Бургер з нутовою котлетою',
        'Chickpea burger',
        159,
        '260 г',
        ['burgers', 'vegetarian', 'vegan', 'dairyFree', 'lactoseFree'],
      ],
      ['Картопля фрі', 'French fries', 79, '150 г', ['vegetarian']],
    ],
  },
  {
    name: 'Кукурудза',
    address: 'вул. Небесної Сотні, 20',
    lat: 50.2619,
    lng: 28.6631,
    bill: 255,
    features: ['mexican', 'pets', 'terrace', 'delivery'],
    kind: ['Такерія', 'Taqueria'],
    categories: ['lunch'],
    items: [
      ['Тако з куркою та лаймом', 'Lime chicken tacos', 198, '250 г', ['meat']],
      [
        'Салат із кукурудзою та авокадо',
        'Corn and avocado salad',
        149,
        '210 г',
        ['salads', 'vegetarian', 'vegan', 'dairyFree', 'lactoseFree'],
      ],
      [
        'Грейпфрутовий лимонад',
        'Grapefruit lemonade',
        68,
        '300 мл',
        ['lemonade'],
      ],
    ],
  },
  {
    name: 'На вугіллі',
    address: 'вул. Івана Мазепи, 36',
    lat: 50.2576,
    lng: 28.6788,
    bill: 270,
    features: ['turkish', 'middleEastern', 'grill', 'parking', 'stepFree'],
    kind: ['Гриль-бар', 'Grill'],
    categories: ['lunch'],
    items: [
      [
        'Курячий кебаб на грилі',
        'Grilled chicken kebab',
        218,
        '320 г',
        ['meat', 'grill'],
      ],
      [
        'Сочевичний суп',
        'Lentil soup',
        105,
        '300 г',
        ['soups', 'vegetarian', 'dairyFree', 'lactoseFree'],
      ],
      ['Чай у склянці', 'Turkish tea', 48, '180 мл', ['tea']],
    ],
  },
  {
    name: 'Карі та рис',
    address: 'вул. Театральна, 11',
    lat: 50.2556,
    lng: 28.6537,
    bill: 235,
    features: ['indian', 'asian', 'quiet', 'wifi', 'delivery'],
    kind: ['Індійська кухня', 'Indian restaurant'],
    categories: ['lunch'],
    items: [
      [
        'Карі з нутом і рисом',
        'Chickpea curry with rice',
        172,
        '350 г',
        ['vegetarian', 'vegan', 'dairyFree', 'lactoseFree', 'coconut'],
      ],
      ['Курка в соусі масала', 'Chicken masala', 224, '310 г', ['meat']],
      [
        'Чай масала на вівсяному молоці',
        'Oat masala chai',
        84,
        '270 мл',
        ['tea', 'oat', 'dairyFree', 'lactoseFree'],
      ],
    ],
  },
  {
    name: 'Парова корзинка',
    address: 'вул. Перемоги, 29',
    lat: 50.2634,
    lng: 28.6492,
    bill: 260,
    features: ['chinese', 'asian', 'booking', 'delivery'],
    kind: ['Димсам-бар', 'Dim sum'],
    categories: ['lunch'],
    items: [
      ['Димсами з куркою', 'Chicken dim sum', 192, '230 г', ['meat']],
      [
        'Смажений рис з овочами',
        'Vegetable fried rice',
        164,
        '310 г',
        ['vegetarian', 'eggFree'],
      ],
      ['Чай із жасмином', 'Jasmine tea', 68, '400 мл', ['tea']],
    ],
  },
  {
    name: 'Сеульська миска',
    address: 'вул. Покровська, 47',
    lat: 50.2732,
    lng: 28.6576,
    bill: 280,
    features: ['korean', 'asian', 'wifi', 'sockets', 'delivery'],
    kind: ['Корейська кухня', 'Korean restaurant'],
    categories: ['lunch'],
    items: [
      [
        'Пібімпап з яловичиною',
        'Beef bibimbap',
        219,
        '360 г',
        ['meat', 'dairyFree', 'lactoseFree'],
      ],
      [
        'Салат з огірків',
        'Cucumber salad',
        97,
        '160 г',
        ['salads', 'vegetarian'],
      ],
      ['Холодний чай із персиком', 'Peach iced tea', 59, '300 мл', ['tea']],
    ],
  },
  {
    name: 'Лайм і базилік',
    address: 'вул. Бориса Лятошинського, 20',
    lat: 50.2557,
    lng: 28.6674,
    bill: 295,
    features: ['thai', 'asian', 'pets', 'delivery'],
    kind: ['Тайська кухня', 'Thai restaurant'],
    categories: ['lunch'],
    items: [
      ['Пад тай із креветками', 'Prawn pad Thai', 252, '340 г', ['fish']],
      [
        'Том кха з грибами',
        'Mushroom tom kha',
        185,
        '310 г',
        ['soups', 'coconut', 'vegetarian', 'dairyFree', 'lactoseFree'],
      ],
      ['Лимонад із лічі', 'Lychee lemonade', 83, '300 мл', ['lemonade']],
    ],
  },
  {
    name: 'Кунжут',
    address: 'вул. Старовільська, 14',
    lat: 50.2594,
    lng: 28.6466,
    bill: 190,
    features: ['middleEastern', 'mediterranean', 'wifi', 'terrace', 'stepFree'],
    kind: ['Хумус-бар', 'Hummus bar'],
    categories: ['lunch'],
    items: [
      [
        'Хумус із пітою',
        'Hummus with pita',
        139,
        '250 г',
        ['vegetarian', 'vegan', 'dairyFree', 'lactoseFree'],
      ],
      [
        'Сендвіч із фалафелем',
        'Falafel sandwich',
        168,
        '290 г',
        ['sandwich', 'vegan', 'vegetarian', 'dairyFree', 'lactoseFree'],
      ],
      ['М’ятний чай', 'Fresh mint tea', 56, '400 мл', ['tea']],
    ],
  },
  {
    name: 'Ранкова пошта',
    address: 'вул. Мала Бердичівська, 9',
    lat: 50.2513,
    lng: 28.6518,
    bill: 125,
    features: [
      'european',
      'specialty',
      'wifi',
      'sockets',
      'power',
      'quiet',
      'pets',
    ],
    kind: ['Кав’ярня', 'Coffee shop'],
    categories: ['coffee', 'dessert'],
    items: [
      [
        'Флет-вайт на вівсяному молоці',
        'Oat flat white',
        89,
        '200 мл',
        ['coffeeDrink', 'oat', 'dairyFree', 'lactoseFree', 'vegan'],
      ],
      [
        'Капучино без лактози',
        'Lactose-free cappuccino',
        83,
        '250 мл',
        ['coffeeDrink', 'lfMilk', 'lactoseFree'],
      ],
      [
        'Мигдалевий круасан',
        'Almond croissant',
        99,
        '110 г',
        ['bakery', 'vegetarian'],
      ],
      [
        'Фільтр-кава',
        'Filter coffee',
        58,
        '250 мл',
        ['coffeeDrink', 'filter', 'lactoseFree', 'dairyFree'],
      ],
    ],
  },
  {
    name: 'Ранок на Подолі',
    address: 'вул. Подільська, 10',
    lat: 50.2542,
    lng: 28.6405,
    bill: 195,
    features: ['ukrainian', 'european', 'kidsMenu', 'play', 'terrace', 'pets'],
    kind: ['Сніданки', 'Breakfast café'],
    categories: ['coffee', 'lunch', 'dessert'],
    items: [
      [
        'Сирники з малиною',
        'Raspberry syrnyky',
        157,
        '240 г',
        ['allDay', 'vegetarian'],
      ],
      [
        'Омлет із зеленню',
        'Herb omelette',
        138,
        '220 г',
        ['allDay', 'vegetarian'],
      ],
      [
        'Лате на мигдальному молоці',
        'Almond latte',
        89,
        '300 мл',
        ['coffeeDrink', 'almond', 'dairyFree', 'lactoseFree'],
      ],
    ],
  },
  {
    name: 'Лимонна цедра',
    address: 'вул. Шевченка, 22',
    lat: 50.2469,
    lng: 28.6652,
    bill: 160,
    features: ['french', 'european', 'preorder', 'wifi', 'quiet'],
    kind: ['Кондитерська', 'Patisserie'],
    categories: ['coffee', 'dessert'],
    items: [
      [
        'Лимонний тарт з меренгою',
        'Lemon meringue tart',
        124,
        '150 г',
        ['cake', 'bakery', 'vegetarian'],
      ],
      [
        'Сорбет із манго',
        'Mango sorbet',
        89,
        '120 г',
        ['iceCream', 'vegetarian', 'vegan', 'lactoseFree', 'dairyFree'],
      ],
      [
        'Матча на соєвому молоці',
        'Soy matcha',
        96,
        '280 мл',
        ['matcha', 'soy', 'dairyFree', 'lactoseFree'],
      ],
    ],
  },
  {
    name: 'Стрічка',
    address: 'вул. Велика Бердичівська, 27',
    lat: 50.2491,
    lng: 28.6582,
    bill: 285,
    features: [
      'italian',
      'european',
      'mediterranean',
      'wifi',
      'terrace',
      'booking',
    ],
    kind: ['Пастерія', 'Pasta bar'],
    categories: ['coffee', 'lunch'],
    items: [
      [
        'Фетучині з грибами на безлактозних вершках',
        'Mushroom fettuccine with lactose-free cream',
        215,
        '320 г',
        ['pasta', 'vegetarian', 'lactoseFree', 'lfCream'],
      ],
      [
        'Спагеті з цукіні',
        'Courgette spaghetti',
        182,
        '280 г',
        ['pasta', 'vegetarian', 'vegan', 'dairyFree', 'lactoseFree'],
      ],
      [
        'Американо без кофеїну',
        'Decaf americano',
        62,
        '150 мл',
        ['coffeeDrink', 'decaf', 'dairyFree', 'lactoseFree'],
      ],
    ],
  },
];
export async function insertShowcase(db: PoolClient) {
  let added = 0;
  for (const [i, s] of samples.entries()) {
    const id = '10000000-0000-4000-8000-' + String(i + 1).padStart(12, '0');
    const rev = id.replace(/^1/, '2');
    const result = await db.query(
      'INSERT INTO place(id,working,published,published_at,ever) VALUES($1,$2,$2,now(),true) ON CONFLICT DO NOTHING',
      [id, rev],
    );
    if (!result.rowCount) continue;
    const cafe = i >= 12 && i <= 14;
    await saveRevision(db, id, rev, {
      name: text(s.name),
      address: text(s.address),
      kind: text(...s.kind),
      point: { lat: s.lat, lng: s.lng },
      averageBillMinor: s.bill * 100,
      categoryKeys: s.categories,
      features: [...s.features, 'takeaway', 'card'],
      hours: Array.from({ length: 7 }, (_, day) => ({
        weekday: day + 1,
        state: 'intervals' as const,
        intervals: [
          {
            start: cafe ? '08:00' : '10:00',
            end: cafe ? '20:00' : '22:00',
            endDayOffset: 0 as const,
          },
        ],
      })),
      menu: {
        kind: 'structured',
        photo: null,
        sections: [
          {
            title: text('Страви та напої', 'Food & drinks'),
            items: s.items.map(([uk, en, price, portion, features]) => ({
              name: text(uk, en),
              portion: text(
                portion,
                portion.replace('мл', 'ml').replace('г', 'g'),
              ),
              priceMinor: price * 100,
              features,
              description: null,
              photo: null,
            })),
          },
        ],
      },
      sources: (['profile', 'menu', 'hours', 'bill'] as const).map((scope) => ({
        scope,
        kind: 'synthetic' as const,
        reference: 'Sprint 1 sample ' + (i + 1),
        checkedAt: new Date().toISOString(),
        mediaPermission: true,
      })),
    });
    added++;
  }
  return added;
}
