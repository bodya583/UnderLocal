export const themeKey = 'fynway.layers.v1';
export function applyTheme(theme: unknown) {
  const night = theme === 'night';
  document.documentElement.toggleAttribute('data-night', night);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', night ? '#101521' : '#0a3cff');
}
try {
  applyTheme(JSON.parse(localStorage.getItem(themeKey) ?? 'null')?.theme);
} catch {
  applyTheme(null);
}
