import type { Amenity, AmenityState } from '@underlocal/contracts/fynway';
export const amenitiesEnabled =
  typeof document !== 'undefined' &&
  !!document.querySelector('meta[name=fynway-amenities][content="1"]');
export const showClassic = (key: string) =>
  !amenitiesEnabled ||
  !['wifi', 'pets', 'stepFree', 'power', 'card'].includes(key);
export const amenityGroups = [
  {
    key: 'pay',
    uk: 'Оплата на касі',
    en: 'At the counter',
    ids: ['card', 'cash'],
  },
  {
    key: 'access',
    uk: 'Головний вхід',
    en: 'Main entrance',
    ids: ['stepFree', 'ramp'],
  },
  {
    key: 'hall',
    uk: 'У залі',
    en: 'In the dining area',
    ids: ['pets', 'wifi'],
  },
  {
    key: 'energy',
    uk: 'Електроживлення',
    en: 'Power supply',
    ids: ['generator'],
  },
] as const;
export const amenityLabels = {
  uk: {
    title: 'Зручності й оплата',
    names: {
      card: 'Оплата карткою',
      cash: 'Готівка',
      stepFree: 'Вхід без сходинок',
      ramp: 'Пандус',
      pets: 'Можна з тваринами',
      wifi: 'Wi-Fi для гостей',
      generator: 'Встановлено генератор',
    },
    states: { yes: 'Так', no: 'Ні', unknown: 'Невідомо' },
    hint: 'Покажемо заклади, де збігаються всі вибрані умови. Натисніть на вибрану відповідь ще раз, щоб зняти її.',
    unknown: '«Невідомо» означає, що актуальних даних немає.',
    access:
      'Інформація стосується лише головного входу. Доступність інших приміщень уточніть у закладі.',
    energy: 'Чи працює зараз генератор, уточніть у закладі.',
    count: 'Є дані',
    low: 'Замало даних для фільтра',
    outdated: 'Термін перевірки минув',
    missing: 'Немає даних перевірки',
    checked: 'Перевірено',
    valid: 'Діє до',
    source: 'Джерело для команди',
    remove: 'Вилучити запис',
    add: 'Додати дані',
    review: 'Перевірено зараз',
    editor:
      'Для кожної умови вкажіть окреме джерело. Зміни з’являться після публікації. Після зміни адреси чи точки перевірте дані знову.',
  },
  en: {
    title: 'Amenities & payment',
    names: {
      card: 'Card payments',
      cash: 'Cash',
      stepFree: 'Step-free entrance',
      ramp: 'Ramp',
      pets: 'Pets allowed',
      wifi: 'Guest Wi-Fi',
      generator: 'Generator installed',
    },
    states: { yes: 'Yes', no: 'No', unknown: 'Unknown' },
    hint: 'All selected conditions must match. Select an answer again to clear it.',
    unknown: 'Unknown means there is no current information.',
    access:
      'Only the main entrance is described. Ask the venue about access to other areas.',
    energy: 'Ask the venue if the generator is running now.',
    count: 'Data for',
    low: 'Too little data to filter',
    outdated: 'Verification expired',
    missing: 'No verification data',
    checked: 'Checked',
    valid: 'Valid until',
    source: 'Internal reference',
    remove: 'Remove entry',
    add: 'Add details',
    review: 'Checked now',
    editor:
      'Add a separate source for each condition. Changes appear after publication. Check again after changing the address or map position.',
  },
} satisfies Record<
  'uk' | 'en',
  {
    names: Record<Amenity, string>;
    states: Record<AmenityState, string>;
    [k: string]: unknown;
  }
>;
export function matchingAmenities(term: string) {
  const clean = (v: string) => v.toLowerCase().replace(/[-‑\s’']/gu, '');
  const needle = clean(term);
  return amenityGroups.flatMap((g) =>
    g.ids.filter((k) =>
      [
        g.uk,
        g.en,
        ...Object.values(amenityLabels).flatMap((l) => [l.title, l.names[k]]),
      ].some((t) => clean(t).includes(needle)),
    ),
  );
}
