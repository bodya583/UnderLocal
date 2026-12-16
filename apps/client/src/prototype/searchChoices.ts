import { categories, type Menu } from '@underlocal/contracts/fynway';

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
