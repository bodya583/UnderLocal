import { detail, uuid, type Text } from '@underlocal/contracts/fynway';

export type Language = 'uk' | 'en';
export type Listing = {
  id: string;
  revision: string;
  published: Date;
  menu: boolean;
};
export type Page = Listing & { name: Text; address: Text };

const escape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const path = (id: string, menu: boolean) =>
  '/places/' + uuid.parse(id) + (menu ? '/menu' : '');
const localized = (text: Text, language: Language) =>
  (text.lang === language ? text.original : (text.translation ?? text.original))
    .replace(/\s+/g, ' ')
    .trim();

export function sitemap(origin: string, rows: Listing[]) {
  const entries: string[] = [];
  for (const row of rows) {
    const stamp = row.published.toISOString();
    for (const menu of row.menu ? [false, true] : [false]) {
      if (entries.length >= 50000)
        throw new Error('Split sitemap before publishing');
      entries.push(
        '<url><loc>' +
          escape(origin + path(row.id, menu)) +
          '</loc><lastmod>' +
          stamp +
          '</lastmod></url>',
      );
    }
  }
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries.join('\n') +
    '\n</urlset>'
  );
}

export function renderPage(
  shell: string,
  origin: string,
  lang: Language,
  menu: boolean,
  page: Page | undefined,
  unavailable = false,
) {
  const uk = lang === 'uk';
  const browse =
    '<a href="/explore">' + (uk ? 'До каталогу' : 'Browse places') + '</a>';
  const missingMenu = !!page && menu && !page.menu;
  const status = unavailable ? 503 : !page || missingMenu ? 404 : 200;
  let title: string, metadata: string, body: string;
  if (status === 200 && page) {
    const name = localized(detail.shape.name.parse(page.name), lang);
    const address = localized(detail.shape.address.parse(page.address), lang);
    const menuLabel = uk ? 'Меню' : 'Menu';
    const heading = menu ? menuLabel + ' · ' + name : name;
    title = heading + ' · Fynway';
    const description = menu
      ? (uk
          ? 'Меню закладу «' + name + '» у Житомирі'
          : 'Menu at ' + name + ' in Zhytomyr') +
        ' · ' +
        address
      : name + ' · ' + (uk ? 'Житомир' : 'Zhytomyr') + ' · ' + address;
    const url = origin + path(page.id, menu);
    const poster =
      origin +
      '/share/' +
      page.id +
      '/' +
      uuid.parse(page.revision) +
      (menu ? '-menu' : '') +
      '.png';
    const tags = {
      'og:type': 'website',
      'og:site_name': 'Fynway',
      'og:title': title,
      'og:description': description,
      'og:url': url,
      'og:locale': uk ? 'uk_UA' : 'en_GB',
      'og:image': poster,
      'og:image:alt': uk ? 'Логотип Fynway' : 'Fynway logo',
      'og:image:type': 'image/png',
      'og:image:width': '512',
      'og:image:height': '512',
    };
    metadata = [
      '<link rel="canonical" href="' + escape(url) + '">',
      '<meta name="description" content="' + escape(description) + '">',
      '<meta name="twitter:card" content="summary">',
      ...Object.entries(tags).map(
        ([key, value]) =>
          '<meta property="' + key + '" content="' + escape(value) + '">',
      ),
    ].join('\n');
    const related =
      menu || page.menu
        ? '<p><a href="' +
          path(page.id, !menu) +
          '">' +
          (menu ? escape(name) : menuLabel) +
          '</a></p>'
        : '';
    body =
      '<h1>' +
      escape(heading) +
      '</h1><p>' +
      escape(address) +
      '</p>' +
      related +
      browse;
  } else {
    const heading = unavailable
      ? uk
        ? 'Каталог тимчасово недоступний'
        : 'Catalogue temporarily unavailable'
      : missingMenu
        ? uk
          ? 'Меню ще не додано'
          : 'Menu not added yet'
        : uk
          ? 'Заклад недоступний'
          : 'Place unavailable';
    title = heading + ' · Fynway';
    metadata =
      '<meta name="robots" content="noindex">' +
      (unavailable
        ? ''
        : '<meta name="fynway-missing" content="' +
          (missingMenu ? 'menu' : 'place') +
          '">');
    body = '<h1>' + heading + '</h1>' + browse;
  }
  // Use replacer functions so dollar signs in a venue name stay literal.
  const html = shell
    .replace('<html lang="uk">', '<html lang="' + lang + '">')
    .replace(
      /<title>[^<]*<\/title>/,
      () => '<title>' + escape(title) + '</title>\n' + metadata,
    )
    .replace(
      '<body>',
      () => '<body><noscript><main>' + body + '</main></noscript>',
    );
  return { status, html };
}
