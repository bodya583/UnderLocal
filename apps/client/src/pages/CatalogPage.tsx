import { demoVenues, venuePagePath, type Locale } from '@underlocal/contracts';
import { Link } from 'react-router';

export function CatalogPage({ locale }: { locale: Locale }) {
  return (
    <>
      <h1>Каталог закладів</h1>
      <ul>
        {demoVenues.map(({ slug, name }) => (
          <li key={slug}>
            <Link to={venuePagePath(locale, slug)}>{name}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
