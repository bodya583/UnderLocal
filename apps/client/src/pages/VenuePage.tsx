import { demoVenues } from '@underlocal/contracts';
import { Link, useParams } from 'react-router';
import { ArrowLeft, MapPin, ReceiptText, Utensils } from 'lucide-react';
import { CheckRange } from './CatalogPage';

export function VenuePage() {
  const { slug } = useParams();
  const venue = demoVenues.find((item) => item.slug === slug);
  return (
    <section className="venue">
      <Link to="/">
        <ArrowLeft />
        Каталог
      </Link>
      <h1>{venue?.name ?? 'Заклад не знайдено'}</h1>
      {venue && (
        <>
          <p>
            <MapPin />
            {venue.address}
          </p>
          <p>
            <Utensils />
            {venue.tags.join(' · ')}
          </p>
          <p>
            <ReceiptText />
            <CheckRange venue={venue} />
          </p>
          <small>Демонстраційні дані</small>
        </>
      )}
    </section>
  );
}
