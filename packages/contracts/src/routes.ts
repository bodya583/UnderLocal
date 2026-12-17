export const locales = ['uk', 'en'] as const;
export type Locale = (typeof locales)[number];

export const routes = {
  home: '/',
  catalog: { uk: '/zaklady', en: '/venues' },
  cafes: { uk: '/zaklady/kaviarni', en: '/venues/cafes' },
  venue: { uk: '/zaklady/:slug', en: '/venues/:slug' },
  favorites: { uk: '/obrane', en: '/favorites' },
  login: { uk: '/vkhid', en: '/login' },
  register: { uk: '/reiestratsiia', en: '/sign-up' },
  verify: { uk: '/pidtverdzhennia', en: '/verify' },
} as const;

export function venuePagePath(locale: Locale, slug: string) {
  return routes.venue[locale].replace(':slug', encodeURIComponent(slug));
}
