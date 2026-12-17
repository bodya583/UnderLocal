import { routes, type Locale, type Venue } from '@underlocal/contracts';
import { ArrowLeft, MapPin, ReceiptText, Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { getVenue } from '../api';
import { CheckRange } from '../components/CheckRange';

// Оформлення з Fynway. Повна сторінка закладу — окрема задача (SRDP-17).
// Дані беремо з GET /venues/:slug, бо каталог показує заклади із сервера.
export function VenuePage({ locale }: { locale: Locale }) {
  const { slug = '' } = useParams();
  const [venue, setVenue] = useState<Venue | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setVenue(undefined);
    getVenue(slug)
      .then((v) => !cancelled && setVenue(v))
      .catch(() => !cancelled && setVenue(null));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <section className="venue">
      <Link to={locale === 'uk' ? routes.home : routes.catalog[locale]}>
        <ArrowLeft />
        Каталог
      </Link>
      <h1>
        {venue === undefined
          ? 'Завантажуємо…'
          : (venue?.name ?? 'Заклад не знайдено')}
      </h1>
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
        </>
      )}
    </section>
  );
}
