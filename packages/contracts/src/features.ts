import { z } from 'zod';
export const groups = [
  {
    id: 'cuisine',
    uk: 'Кухня',
    en: 'Cuisine',
    options: [
      { key: 'ukrainian', uk: 'Українська', en: 'Ukrainian' },
      { key: 'italian', uk: 'Італійська', en: 'Italian' },
      { key: 'japanese', uk: 'Японська', en: 'Japanese' },
      { key: 'georgian', uk: 'Грузинська', en: 'Georgian' },
      { key: 'french', uk: 'Французька', en: 'French' },
      { key: 'asian', uk: 'Азійська', en: 'Asian' },
      { key: 'european', uk: 'Європейська', en: 'European' },
      { key: 'american', uk: 'Американська', en: 'American' },
      { key: 'mexican', uk: 'Мексиканська', en: 'Mexican' },
      { key: 'turkish', uk: 'Турецька', en: 'Turkish' },
      { key: 'indian', uk: 'Індійська', en: 'Indian' },
      { key: 'chinese', uk: 'Китайська', en: 'Chinese' },
      { key: 'korean', uk: 'Корейська', en: 'Korean' },
      { key: 'thai', uk: 'Тайська', en: 'Thai' },
      { key: 'mediterranean', uk: 'Середземноморська', en: 'Mediterranean' },
      { key: 'middleEastern', uk: 'Близькосхідна', en: 'Middle Eastern' },
    ],
  },
  {
    id: 'diet',
    uk: 'Харчування',
    en: 'Dietary options',
    options: [
      {
        key: 'vegetarian',
        uk: 'Вегетаріанські страви',
        en: 'Vegetarian dishes',
      },
      { key: 'vegan', uk: 'Веганські страви', en: 'Vegan dishes' },
      { key: 'meat', uk: 'Страви з м’ясом', en: 'Meat dishes' },
      { key: 'fish', uk: 'Риба й морепродукти', en: 'Fish & seafood' },
      { key: 'halal', uk: 'Халяль', en: 'Halal' },
      { key: 'kidsMenu', uk: 'Дитяче меню', en: 'Kids’ menu' },
    ],
  },
  {
    id: 'ingredients',
    uk: 'Склад і алергени',
    en: 'Ingredients & allergens',
    options: [
      { key: 'lactoseFree', uk: 'Без лактози', en: 'Lactose-free' },
      { key: 'dairyFree', uk: 'Без молочних продуктів', en: 'Dairy-free' },
      { key: 'glutenFree', uk: 'Без глютену', en: 'Gluten-free' },
      { key: 'eggFree', uk: 'Без яєць', en: 'Egg-free' },
      { key: 'nutFree', uk: 'Без горіхів', en: 'Tree nut-free' },
      { key: 'peanutFree', uk: 'Без арахісу', en: 'Peanut-free' },
      { key: 'soyFree', uk: 'Без сої', en: 'Soy-free' },
      { key: 'sesameFree', uk: 'Без кунжуту', en: 'Sesame-free' },
      { key: 'fishFree', uk: 'Без риби', en: 'Fish-free' },
      { key: 'shellfishFree', uk: 'Без ракоподібних', en: 'Crustacean-free' },
      { key: 'sugarFree', uk: 'Без доданого цукру', en: 'No added sugar' },
      { key: 'lfMilk', uk: 'Безлактозне молоко', en: 'Lactose-free milk' },
      { key: 'lfCream', uk: 'Безлактозні вершки', en: 'Lactose-free cream' },
      { key: 'oat', uk: 'Вівсяне молоко', en: 'Oat milk' },
      { key: 'almond', uk: 'Мигдальне молоко', en: 'Almond milk' },
      { key: 'coconut', uk: 'Кокосове молоко', en: 'Coconut milk' },
      { key: 'soy', uk: 'Соєве молоко', en: 'Soy milk' },
      { key: 'regular', uk: 'Коров’яче молоко', en: 'Cow’s milk' },
    ],
  },
  {
    id: 'food',
    uk: 'Страви',
    en: 'Food',
    options: [
      { key: 'pizza', uk: 'Піца', en: 'Pizza' },
      { key: 'pasta', uk: 'Паста', en: 'Pasta' },
      { key: 'sushi', uk: 'Суші й роли', en: 'Sushi & rolls' },
      { key: 'burgers', uk: 'Бургери', en: 'Burgers' },
      { key: 'salads', uk: 'Салати', en: 'Salads' },
      { key: 'soups', uk: 'Супи', en: 'Soups' },
      { key: 'grill', uk: 'Гриль', en: 'Grill' },
      { key: 'bakery', uk: 'Випічка', en: 'Pastries' },
      { key: 'sandwich', uk: 'Сендвічі', en: 'Sandwiches' },
      { key: 'cake', uk: 'Торти', en: 'Cakes' },
      { key: 'iceCream', uk: 'Морозиво', en: 'Ice cream' },
      { key: 'allDay', uk: 'Сніданки весь день', en: 'All-day breakfast' },
    ],
  },
  {
    id: 'drinks',
    uk: 'Напої',
    en: 'Drinks',
    options: [
      { key: 'coffeeDrink', uk: 'Кава', en: 'Coffee' },
      { key: 'specialty', uk: 'Спешелті-кава', en: 'Specialty coffee' },
      { key: 'filter', uk: 'Фільтр-кава', en: 'Filter coffee' },
      { key: 'decaf', uk: 'Кава без кофеїну', en: 'Decaf' },
      { key: 'matcha', uk: 'Матча', en: 'Matcha' },
      { key: 'tea', uk: 'Чай', en: 'Tea' },
      { key: 'lemonade', uk: 'Лимонади', en: 'Lemonade' },
      { key: 'cocktails', uk: 'Коктейлі', en: 'Cocktails' },
      { key: 'wine', uk: 'Вино', en: 'Wine' },
    ],
  },
  {
    id: 'service',
    uk: 'Як замовити',
    en: 'Service',
    options: [
      { key: 'takeaway', uk: 'Із собою', en: 'Takeaway' },
      { key: 'delivery', uk: 'Доставка', en: 'Delivery' },
      { key: 'booking', uk: 'Бронювання столика', en: 'Reservations' },
      { key: 'card', uk: 'Оплата карткою', en: 'Card payment' },
      { key: 'preorder', uk: 'Передзамовлення', en: 'Pre-order' },
    ],
  },
  {
    id: 'space',
    uk: 'У закладі',
    en: 'Amenities',
    options: [
      { key: 'terrace', uk: 'Тераса', en: 'Terrace' },
      { key: 'wifi', uk: 'Wi-Fi', en: 'Wi-Fi' },
      { key: 'sockets', uk: 'Розетки', en: 'Power outlets' },
      { key: 'power', uk: 'Резервне живлення', en: 'Backup power' },
      { key: 'pets', uk: 'З тваринами', en: 'Pet friendly' },
      { key: 'stepFree', uk: 'Вхід без сходинок', en: 'Step-free entrance' },
      { key: 'parking', uk: 'Паркування', en: 'Parking' },
      { key: 'play', uk: 'Дитяча зона', en: 'Play area' },
      { key: 'quiet', uk: 'Тихий зал', en: 'Quiet room' },
    ],
  },
] as const;
export type Feature = (typeof groups)[number]['options'][number]['key'];
export type Option = { key: Feature; uk: string; en: string };
export const options: Option[] = groups.flatMap<Option>((g) => g.options);
export const features = z
  .array(z.enum(options.map((o) => o.key)))
  .max(options.length)
  .refine((a) => new Set(a).size === a.length);
export type Selection = { include?: Feature[]; exclude?: Feature[] };
const alternatives = new Set<Feature>(groups[0].options.map((o) => o.key));
export const ingredientKeys = new Set<Feature>(
  groups[2].options.map((o) => o.key),
);
export const dishGroups = groups.filter((g) =>
  ['ingredients', 'food', 'drinks', 'diet'].includes(g.id),
);
export const dishKeys = new Set<Feature>(
  dishGroups.flatMap<Feature>((g) => g.options.map((o) => o.key)),
);
export const itemFeatures = features.refine((keys) =>
  keys.every((k) => dishKeys.has(k)),
);
export const venueFeatures = features.refine((keys) =>
  keys.every((k) => !ingredientKeys.has(k)),
);
// Ingredient requirements and requested dish types must be confirmed on the same item.
export function matchesFeatures(
  available: Feature[] = [],
  { include = [], exclude = [] }: Selection,
  dishes: Feature[][] = [],
) {
  if (include.some((k) => ingredientKeys.has(k))) {
    const needed = include.filter((k) => dishKeys.has(k));
    if (!dishes.some((keys) => needed.every((k) => keys.includes(k))))
      return false;
  }
  const cuisines = include.filter((k) => alternatives.has(k));
  return (
    !exclude.some((k) => available.includes(k)) &&
    (!cuisines.length || cuisines.some((k) => available.includes(k))) &&
    include.every((k) => alternatives.has(k) || available.includes(k))
  );
}
