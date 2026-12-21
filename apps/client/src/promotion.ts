import type { Slot } from '@underlocal/contracts/promotion';
import './promotion.css';

export const promotionsEnabled = !!document.querySelector(
  'meta[name="fynway-promotions"][content="1"]',
);

// Changing reviewed text requires a new creative/disclosure version.
export const adCopy = {
  uk: {
    label: 'Реклама',
    sample: 'Тестове розміщення',
    why: 'Приклад платного показу за вашими фільтрами. Порядок закладів не змінюється.',
    'profile-v1': 'Про заклад',
    'menu-v1': 'Переглянути меню',
  },
  en: {
    label: 'Ad',
    sample: 'Test placement',
    why: 'Sample paid placement matching your filters. The list order stays the same.',
    'profile-v1': 'View place',
    'menu-v1': 'View menu',
  },
} satisfies Record<
  'uk' | 'en',
  Record<'label' | 'sample' | 'why' | Slot['creative'], string>
>;
