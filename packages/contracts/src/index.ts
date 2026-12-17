export { endpoints, venuePath } from './endpoints.js';
export { locales, routes, venuePagePath, type Locale } from './routes.js';

/** Відповідь на вхід і реєстрацію: код надіслано на пошту. */
export interface EmailChallenge {
  challengeId: string;
  email: string;
  /** Скільки секунд чекати до повторного надсилання коду. */
  resendIn: number;
}

/** Довжина коду з листа і мінімальна довжина пароля. */
export const codeLength = 6;
export const minPasswordLength = 8;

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
