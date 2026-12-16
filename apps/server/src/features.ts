import type { Feature } from '@underlocal/contracts/fynway';
import { mode } from './db.ts';
// Older synthetic revisions predate the optional feature list. Never infer diet
// or ingredients from a dish title. A published empty list overrides these.
const examples: Record<string, Feature[]> = {
  '1': [
    'ukrainian',
    'european',
    'vegetarian',
    'meat',
    'kidsMenu',
    'allDay',
    'salads',
    'sandwich',
    'tea',
    'lemonade',
    'terrace',
    'booking',
    'takeaway',
    'card',
    'stepFree',
    'wifi',
    'pets',
  ],
  '2': [
    'specialty',
    'filter',
    'decaf',
    'matcha',
    'tea',
    'bakery',
    'vegan',
    'wifi',
    'sockets',
    'power',
    'pets',
    'quiet',
    'takeaway',
    'card',
    'stepFree',
  ],
  '3': [
    'french',
    'european',
    'vegetarian',
    'cake',
    'iceCream',
    'bakery',
    'tea',
    'preorder',
    'delivery',
    'takeaway',
    'card',
    'play',
    'parking',
  ],
  '4': [
    'italian',
    'mediterranean',
    'vegetarian',
    'vegan',
    'fish',
    'meat',
    'pizza',
    'pasta',
    'salads',
    'soups',
    'wine',
    'terrace',
    'booking',
    'delivery',
    'card',
    'parking',
    'kidsMenu',
  ],
  '6': [
    'american',
    'vegetarian',
    'burgers',
    'sandwich',
    'bakery',
    'specialty',
    'filter',
    'lemonade',
    'wifi',
    'sockets',
    'takeaway',
    'card',
    'pets',
    'terrace',
  ],
};
export function profileFeatures(id: string, features?: Feature[]) {
  if (features !== undefined) return features;
  return mode === 'demo' &&
    /^00000000-0000-4000-8000-00000000000[12346]$/.test(id)
    ? examples[id.slice(-1)]
    : undefined;
}

const sampleItems: Record<string, Feature[]> = {
  '101': ['sandwich', 'vegetarian', 'lactoseFree', 'dairyFree'],
  '102': ['coffeeDrink', 'lactoseFree', 'lfMilk'],
  '104': ['pasta', 'vegetarian', 'lactoseFree', 'lfCream'],
};
export function dishFeatures(
  revision: string,
  keys: Feature[][] | null,
): Feature[][] {
  if (keys?.length) return keys;
  if (
    mode === 'demo' &&
    /^00000000-0000-4000-8000-00000000010[124]$/.test(revision)
  )
    return [sampleItems[revision.slice(-3)]];
  return [];
}
