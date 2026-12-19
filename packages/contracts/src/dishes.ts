import { classifyMenu } from './menuChoices.js';
import { z } from 'zod';
import { dishKeys, groups, type Feature, type Selection } from './features.js';
import type { Menu } from './models.js';

export const substances = [
  'lactose',
  'meat',
  'sugar',
  'milk',
  'treeNuts',
] as const;
export const requirementKeys = [
  'lactoseFree',
  'meatFree',
  'noSugar',
  'vegan',
  'dairyFree',
  'nutFree',
] as const;
export const requirements = z
  .array(z.enum(requirementKeys))
  .max(requirementKeys.length)
  .refine((a) => new Set(a).size === a.length);
export type Requirement = (typeof requirementKeys)[number];
const presence = z.enum(['present', 'absent', 'unknown']);
export const declaration = z
  .strictObject({
    checkedAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
    substances: z.partialRecord(z.enum(substances), presence),
    vegan: z.enum(['yes', 'no', 'unknown']),
    crossContact: z.enum(['possible', 'unknown']),
  })
  .refine((v) => Date.parse(v.checkedAt) < Date.parse(v.expiresAt));
export type Declaration = z.infer<typeof declaration>;
export function currentDeclaration(d?: Declaration, now = Date.now()) {
  return d && Date.parse(d.checkedAt) <= now && now < Date.parse(d.expiresAt)
    ? d
    : undefined;
}
const categories = z.enum([
  'coffee',
  'lunch',
  'dessert',
  'fastfood',
  'breakfast',
]);
export const dishCategories = z
  .array(categories)
  .min(1)
  .max(5)
  .refine((keys) => new Set(keys).size === keys.length);
type Category = z.infer<typeof categories>;
export const kinds: Record<Category, Feature[]> = {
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

export type DishFilters = {
  dishCategories?: Category[];
  dishQuery?: string;
  itemPriceMaxMinor?: number | null;
  dishRequirements?: Requirement[];
};
export function searchesMenu(v: DishFilters) {
  return !!(
    v.dishQuery?.trim() ||
    v.itemPriceMaxMinor != null ||
    v.dishRequirements?.length
  );
}
const ingredient = {
  lactoseFree: 'lactose',
  meatFree: 'meat',
  noSugar: 'sugar',
  dairyFree: 'milk',
  nutFree: 'treeNuts',
} as const;
export function confirmed(d: Declaration | undefined, k: Requirement) {
  return k === 'vegan'
    ? d?.vegan === 'yes'
    : d?.substances[ingredient[k]] === 'absent';
}
export type PublicItem = Menu['sections'][number]['items'][number];
const ordinary = new Set<Feature>(
  groups
    .filter((g) => g.id === 'food' || g.id === 'drinks')
    .flatMap<Feature>((g) => g.options.map((o) => o.key)),
);
export function venueSelection(s: Selection) {
  return {
    include: s.include?.filter((k) => !dishKeys.has(k)),
    exclude: s.exclude?.filter((k) => !dishKeys.has(k)),
  };
}
export const normalize = (s: string) =>
  s.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
export function matchingItems(
  items: PublicItem[],
  revisionId: string,
  s: DishFilters & Selection,
  now: number,
) {
  const matches = [];
  for (const item of items) {
    const { name, id, priceMinor, features = [] } = item;
    if (
      s.itemPriceMaxMinor != null &&
      (priceMinor === null || priceMinor > s.itemPriceMaxMinor)
    )
      continue;
    if (
      s.dishQuery &&
      ![name.original, name.translation].some(
        (v) => v && normalize(v).includes(s.dishQuery!),
      )
    )
      continue;
    if (
      s.dishCategories &&
      !s.dishCategories.some((k) =>
        k === 'fastfood' || k === 'breakfast'
          ? classifyMenu([name]).includes(k)
          : kinds[k].some((tag) => features.includes(tag)),
      )
    )
      continue;
    const d = currentDeclaration(item.declaration, now);
    if (s.dishRequirements?.some((k) => !confirmed(d, k))) continue;
    // An omitted tag never certifies the absence of an ingredient.
    const satisfies = (k: Feature, positive: boolean) => {
      if (!dishKeys.has(k)) return true;
      if (ordinary.has(k)) return features.includes(k) === positive;
      if (!d) return false;
      if (k === 'meat')
        return d.substances.meat === (positive ? 'present' : 'absent');
      if (k === 'vegan') return d.vegan === (positive ? 'yes' : 'no');
      if (k in ingredient)
        return (
          d.substances[ingredient[k as keyof typeof ingredient]] ===
          (positive ? 'absent' : 'present')
        );
      return positive && features.includes(k);
    };
    if (
      s.include?.some((k) => !satisfies(k, true)) ||
      s.exclude?.some((k) => !satisfies(k, false))
    )
      continue;
    matches.push({
      id,
      revisionId,
      name,
      priceMinor,
      features: features.filter((k) => ordinary.has(k)),
      ...(d ? { declaration: d } : {}),
    });
  }
  return matches;
}
