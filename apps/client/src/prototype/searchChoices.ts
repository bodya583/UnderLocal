import {
  matchesFeatures,
  type PlaceSummary,
  type Selection,
  categories,
  type Menu,
  type Feature,
} from '@underlocal/contracts/fynway';

const fromMenu = [
  {
    key: 'breakfast',
    label: { uk: 'Сніданки', en: 'Breakfast' },
    match:
      /снідан|breakfast|омлет|omelette?|яєчн|яйцем пашот|poached egg|сирник/iu,
  },
  {
    key: 'fastfood',
    label: { uk: 'Фастфуд', en: 'Fast food' },
    match:
      /фаст[ -]?фуд|fast[ -]?food|бургер|burger|шаурм|шаверм|хот[ -]?дог|hot[ -]?dog|картопл[яі] фрі|fries|нагетс|наггетс|nuggets|сендвіч|сандвіч|sandwich|донер|кебаб|kebab|піца|піци|pizza/iu,
  },
] as const;
export const searchChoices = [...categories, ...fromMenu];
export type Category = (typeof searchChoices)[number]['key'];
export function menuChoice(
  key: Category,
): key is (typeof fromMenu)[number]['key'] {
  return fromMenu.some((c) => c.key === key);
}
export function menuKeys(menu: Menu): Category[] {
  const names = menu.sections.flatMap((section) => [
    section.title,
    ...section.items.map((item) => item.name),
  ]);
  return fromMenu
    .filter((c) =>
      names.some(
        (name) =>
          c.match.test(name.original) || c.match.test(name.translation ?? ''),
      ),
    )
    .map((c) => c.key);
}

// When a user narrows a venue category by ingredients, only consider
// dishes from that category. Never derive an ingredient from the name.
const kinds: Record<Category, Feature[]> = {
  coffee: ['coffeeDrink', 'specialty', 'filter', 'decaf'],
  dessert: ['cake', 'iceCream', 'bakery'],
  lunch: [
    'pasta',
    'pizza',
    'soups',
    'salads',
    'sandwich',
    'burgers',
    'grill',
    'sushi',
    'meat',
    'fish',
  ],
  breakfast: ['allDay', 'sandwich', 'bakery'],
  fastfood: ['sandwich', 'pizza', 'burgers'],
};
type Criteria = Selection & { picks?: Category[]; category: Category | null };
export function selectedDishes(
  items: Feature[][] | undefined,
  selection: Criteria,
) {
  const keys =
    selection.picks ?? (selection.category ? [selection.category] : []);
  if (!keys.length) return items;
  return items?.filter((tags) =>
    keys.some((k) => kinds[k].some((t) => tags.includes(t))),
  );
}

export function offers(
  place: PlaceSummary,
  criteria: Criteria,
  option: Feature,
) {
  if (!place.features?.includes(option)) return false;
  return matchesFeatures(
    place.features,
    {
      include: [...new Set([...(criteria.include ?? []), option])],
      exclude: criteria.exclude?.filter((k) => k !== option),
    },
    selectedDishes(place.dishFeatures, criteria),
  );
}
