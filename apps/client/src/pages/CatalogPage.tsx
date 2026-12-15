import { demoVenues } from '@underlocal/contracts';
import { Link } from 'react-router';

export function CatalogPage() {
  return (
    <>
      <h1>Каталог закладів</h1>
      <ul>
        {demoVenues.map(({ slug, name }) => (
          <li key={slug}>
            <Link to={`/venues/${slug}`}>{name}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
