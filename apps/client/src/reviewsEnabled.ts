export const reviewsEnabled =
  import.meta.env.VITE_GUEST_ACCOUNTS !== '0' &&
  import.meta.env.VITE_FAVOURITES !== '0' &&
  !!document.querySelector('meta[name="fynway-reviews"]');
