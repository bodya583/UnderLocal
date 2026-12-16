export { endpoints, venuePath } from './endpoints.js';
export { locales, routes, venuePagePath, type Locale } from './routes.js';

export interface Venue {
  slug: string;
  name: string;
  address: string;
  tags: string[];
  /** Межі середнього чека в гривнях. */
  checkMin: number | null;
  checkMax: number | null;
  menuUrl: string | null;
  latitude: number;
  longitude: number;
}

export const demoVenues: Venue[] = [
  {
    slug: 'ranok',
    name: 'Ранок',
    address: 'Київ, вул. Ярославів Вал, 12',
    tags: ['Кава', 'Сніданки'],
    checkMin: 150,
    checkMax: 350,
    menuUrl: 'https://example.com/ranok/menu',
    latitude: 50.4507,
    longitude: 30.5104,
  },
  {
    slug: 'tykha-bulochna',
    name: 'Тиха булочна',
    address: 'Київ, вул. Рейтарська, 8',
    tags: ['Випічка', 'Десерти'],
    checkMin: 80,
    checkMax: 200,
    menuUrl: null,
    latitude: 50.4527,
    longitude: 30.5121,
  },
  {
    slug: 'dvir',
    name: 'Двір',
    address: 'Київ, вул. Верхній Вал, 18',
    tags: ['Бістро', 'Тераса'],
    checkMin: null,
    checkMax: null,
    menuUrl: null,
    latitude: 50.4672,
    longitude: 30.5117,
  },
];
