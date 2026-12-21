import { counterLabels } from './counterLabels';
import type { PlaceSummary } from '@underlocal/contracts/fynway';
const art: Record<string, [number, string, string]> = {
  '1': [0, 'Бістро', 'Bistro'],
  '2': [1, 'Кав’ярня', 'Coffee shop'],
  '3': [2, 'Кондитерська', 'Patisserie'],
  '4': [3, 'Траторія', 'Trattoria'],
  '6': [4, 'Кав’ярня', 'Coffee shop'],
};
const kinds: [string, string][] = [
  ['Українська кухня', 'Ukrainian restaurant'],
  ['Піцерія', 'Pizzeria'],
  ['Суші-бар', 'Sushi bar'],
  ['Грузинська кухня', 'Georgian restaurant'],
  ['Бургерна', 'Burger bar'],
  ['Такерія', 'Taqueria'],
  ['Гриль-бар', 'Grill'],
  ['Індійська кухня', 'Indian restaurant'],
  ['Димсам-бар', 'Dim sum'],
  ['Корейська кухня', 'Korean restaurant'],
  ['Тайська кухня', 'Thai restaurant'],
  ['Хумус-бар', 'Hummus bar'],
  ['Кав’ярня', 'Coffee shop'],
  ['Сніданки', 'Breakfast café'],
  ['Кондитерська', 'Patisserie'],
  ['Пастерія', 'Pasta bar'],
  ['Варенична', 'Dumpling café'],
  ['Кав’ярня', 'Coffee shop'],
  ['Раменна', 'Ramen bar'],
  ['Шаурма', 'Shawarma shop'],
  ['Кафе-морозиво', 'Ice cream parlour'],
  ['Пекарня', 'Bakery'],
  ['Поке-бар', 'Poké bar'],
  ['Кафе сніданків', 'Breakfast café'],
  ['Матча-бар', 'Matcha bar'],
];
export function story(p: PlaceSummary, lang = 'uk') {
  const index = /^10000000-0000-4000-8000-0000000000\d{2}$/.test(p.id)
    ? Number(p.id.slice(-2)) - 1
    : -1;
  const s: [number, string, string] | undefined = kinds[index]
    ? [6 + index, ...kinds[index]]
    : p.id.startsWith('00000000-0000-4000-8000-00000000000')
      ? art[p.id.slice(-1)]
      : undefined;
  const local = (v: PlaceSummary['name']) =>
    v.lang === lang ? v.original : (v.translation ?? v.original);
  return {
    title: local(p.name),
    address: local(p.address),
    genre: p.counter ? counterLabels.uk.kind : (s?.[1] ?? 'Заклад'),
    en: p.counter ? counterLabels.en.kind : (s?.[2] ?? 'Food & drink'),
    tile: s?.[0] ?? null,
    fallback:
      !s || p.counter
        ? (['lunch', 'dessert', 'coffee'] as const).find((key) =>
            p.categoryKeys.includes(key),
          )
        : undefined,
  };
}
export type Sort =
  'standard' | 'byName' | 'byBill' | 'byRange' | 'byRating' | 'byPopularity';
export type Order = { field: Sort; descending: boolean };
export function ordered(
  places: PlaceSummary[],
  { field, descending }: Order,
  lang: 'uk' | 'en',
) {
  if (field === 'standard') return places;
  const direction = descending ? -1 : 1;
  const names =
    field === 'byName' ? new Intl.Collator(lang, { numeric: true }) : null;
  return [...places].sort((a, b) => {
    if (names)
      return (
        direction * names.compare(story(a, lang).title, story(b, lang).title)
      );
    if (field === 'byRating' || field === 'byPopularity') {
      const metric = (p: PlaceSummary) =>
        field === 'byRating'
          ? (p.rating?.average ?? null)
          : (p.rating?.count ?? 0);
      const x = metric(a),
        y = metric(b);
      return x === y
        ? (b.rating?.count ?? 0) - (a.rating?.count ?? 0)
        : x === null
          ? 1
          : y === null
            ? -1
            : direction * (x - y);
    }
    const key = field === 'byBill' ? 'averageBillMinor' : 'distanceMeters';
    const x = a[key],
      y = b[key];
    return x === y ? 0 : x === null ? 1 : y === null ? -1 : direction * (x - y);
  });
}
