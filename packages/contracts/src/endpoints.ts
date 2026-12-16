const venues = '/venues';

export const endpoints = {
  health: '/health',
  login: '/auth/login',
  venues,
  venueBySlug: `${venues}/:slug`,
} as const;

export function venuePath(slug: string) {
  return endpoints.venueBySlug.replace(':slug', encodeURIComponent(slug));
}
