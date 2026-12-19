import type { Requirement, Declaration } from '@underlocal/contracts/fynway';
export const dishesEnabled =
  typeof document !== 'undefined' &&
  !!document.querySelector('meta[name=fynway-dishes][content="1"]');
export const dishLabels = {
  uk: {
    name: 'Назва страви',
    dish: 'Страва',
    mode: 'Де шукати',
    scope: 'Пошук у меню',
    price: 'Ціна страви до, грн',
    max: 'До ',
    amountError: 'Введіть суму в гривнях, наприклад 150,50.',
    hint: 'Назва, ціна та склад мають збігатися в одній позиції. Середній чек можна вказати окремо.',
    notice:
      'Дані про склад умовні. Уточніть у закладі склад і можливий контакт з алергенами.',
    criteria: {
      lactoseFree: 'Без лактози',
      meatFree: 'Без м’яса',
      noSugar: 'Без цукру',
      vegan: 'Веганська',
      dairyFree: 'Без молочних продуктів',
      nutFree: 'Без горіхів',
    },
    ingredients: {
      lactose: 'Лактоза',
      meat: 'М’ясо',
      sugar: 'Цукор',
      milk: 'Молоко',
      treeNuts: 'Горіхи',
    },
    states: {
      unknown: 'Невідомо',
      absent: 'За даними меню немає',
      present: 'Є у складі',
      yes: 'Так',
      no: 'Ні',
      possible: 'Можливий',
    },
    stale: 'Меню змінилося або позицію вилучено. Нижче — актуальне меню.',
    matched: 'Знайдено в меню',
    unknown: 'Актуальних відомостей про склад немає.',
    checked: 'Перевірено',
    contact: 'Перехресний контакт',
    noResults:
      'Змініть назву, ціну або вимоги до складу. Шукаємо лише в текстових меню.',
  },
  en: {
    name: 'Dish name',
    dish: 'Dish',
    mode: 'Search in',
    scope: 'Search the menu',
    price: 'Item price up to, UAH',
    max: 'Up to ',
    amountError: 'Enter an amount in UAH, e.g. 150.50.',
    hint: 'Name, price and ingredients must match one item. Set an average bill separately.',
    notice:
      'Ingredients are illustrative. Check the recipe and possible cross-contact with the venue.',
    criteria: {
      lactoseFree: 'Lactose-free',
      meatFree: 'Meat-free',
      noSugar: 'Sugar-free',
      vegan: 'Vegan',
      dairyFree: 'Dairy-free',
      nutFree: 'Tree nut-free',
    },
    ingredients: {
      lactose: 'Lactose',
      meat: 'Meat',
      sugar: 'Sugar',
      milk: 'Milk',
      treeNuts: 'Tree nuts',
    },
    states: {
      unknown: 'Unknown',
      absent: 'Listed as absent',
      present: 'Present',
      yes: 'Yes',
      no: 'No',
      possible: 'Possible',
    },
    stale:
      'The menu has changed or this item was removed. The current menu is below.',
    matched: 'Found on the menu',
    unknown: 'No current ingredient information.',
    checked: 'Checked',
    contact: 'Cross-contact',
    noResults:
      'Try another name, price or ingredient filter. Only text menus are searchable.',
  },
} satisfies Record<
  'uk' | 'en',
  {
    criteria: Record<Requirement, string>;
    ingredients: Record<keyof Declaration['substances'], string>;
    [key: string]: unknown;
  }
>;
