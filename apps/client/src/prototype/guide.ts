import { prototype } from './PointPicker';
import { publicDemo } from '@underlocal/contracts/demo';
import {
  normalize,
  type Filters,
  type PlaceSummary,
} from '@underlocal/contracts/fynway';

export const demo = publicDemo();
// Editorial aliases for the five public demo records only. Never mutate the
// contract, calculated distances, prices, publication state or private fields.
const stories: Record<
  string,
  {
    title: string;
    address: string;
    genre: string;
    en: string;
    section: string;
    item: string;
    tile: number;
    x: number;
    y: number;
  }
> = {
  '1': {
    title: 'Жовток і хліб',
    address: 'вул. Михайлівська, 12',
    genre: 'Бістро',
    en: 'Bistro',
    section: 'Сніданки',
    item: 'Тост з авокадо та яйцем пашот',
    tile: 0,
    x: 46,
    y: 49,
  },
  '2': {
    title: 'Чорне зерно',
    address: 'вул. Київська, 28',
    genre: 'Кав’ярня',
    en: 'Coffee shop',
    section: 'Кава',
    item: 'Еспресо',
    tile: 1,
    x: 70,
    y: 29,
  },
  '3': {
    title: 'Крем і крихта',
    address: 'вул. Перемоги, 7',
    genre: 'Кондитерська',
    en: 'Patisserie',
    section: '',
    item: '',
    tile: 2,
    x: 23,
    y: 30,
  },
  '4': {
    title: 'Тісто',
    address: 'вул. Велика Бердичівська, 41',
    genre: 'Траторія',
    en: 'Trattoria',
    section: 'Паста',
    item: 'Тальятеле з томатами',
    tile: 3,
    x: 69,
    y: 71,
  },
  '6': {
    title: 'Друга хвиля',
    address: 'вул. Михайлівська, 12',
    genre: 'Кав’ярня',
    en: 'Coffee shop',
    section: '',
    item: '',
    tile: 4,
    x: 46,
    y: 49,
  },
};
export function story(p: PlaceSummary) {
  const seed = p.id.startsWith('00000000-0000-4000-8000-00000000000')
    ? stories[p.id.slice(-1)]
    : undefined;
  if (prototype && seed) return seed;
  return {
    title: p.name.original,
    address: p.address.original,
    genre: seed?.genre ?? 'Заклад',
    en: seed?.en ?? 'Food & drink',
    tile: seed?.tile ?? null,
    section: '',
    item: '',
    x: 50,
    y: 50,
  };
}
export function find(filters: Filters) {
  const response = demo.search(filters);
  if (!filters.q || 'error' in response) return response;
  const all = demo.search({ ...filters, q: '' });
  if ('error' in all) return all;
  const query = normalize(filters.q);
  const data = all.data.filter(
    (p) =>
      response.data.some((r) => r.id === p.id) ||
      [story(p).title, story(p).address].some((v) =>
        normalize(v).includes(query),
      ),
  );
  return { ...response, data, meta: { ...response.meta, total: data.length } };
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
