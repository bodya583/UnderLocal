import type { PlaceSummary } from '@underlocal/contracts/fynway';
const art: Record<string, [number, string, string]> = {
  '1': [0, 'Бістро', 'Bistro'],
  '2': [1, 'Кав’ярня', 'Coffee shop'],
  '3': [2, 'Кондитерська', 'Patisserie'],
  '4': [3, 'Траторія', 'Trattoria'],
  '6': [4, 'Кав’ярня', 'Coffee shop'],
};
export function story(p: PlaceSummary, lang = 'uk') {
  const s = p.id.startsWith('00000000-0000-4000-8000-00000000000')
    ? art[p.id.slice(-1)]
    : undefined;
  const local = (v: PlaceSummary['name']) =>
    v.lang === lang ? v.original : (v.translation ?? v.original);
  return {
    title: local(p.name),
    address: local(p.address),
    genre: s?.[1] ?? 'Заклад',
    en: s?.[2] ?? 'Food & drink',
    tile: s?.[0] ?? null,
  };
}
export type Sort = 'standard' | 'byName' | 'byBill' | 'byRange';
export type Order = { field: Sort; descending: boolean };
export function ordered(places: PlaceSummary[], { field, descending }: Order) {
  if (field === 'standard') return places;
  const direction = descending ? -1 : 1;
  return [...places].sort((a, b) => {
    if (field === 'byName')
      return direction * story(a).title.localeCompare(story(b).title, 'uk');
    const key = field === 'byBill' ? 'averageBillMinor' : 'distanceMeters';
    const x = a[key],
      y = b[key];
    return x === y ? 0 : x === null ? 1 : y === null ? -1 : direction * (x - y);
  });
}
