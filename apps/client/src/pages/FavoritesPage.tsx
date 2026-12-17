import { routes, type Locale } from '@underlocal/contracts';
import { ArrowRight, Bookmark } from 'lucide-react';
import { Link } from 'react-router';

// Оформлення з Fynway. Збереження обраного — окрема задача (SRDP-17, SRDP-20).
export function FavoritesPage({ locale }: { locale: Locale }) {
  return (
    <section className="quiet">
      <Bookmark />
      <h1>Обране</h1>
      <p>Тут поки порожньо.</p>
      <Link
        className="primary"
        to={locale === 'uk' ? routes.home : routes.catalog[locale]}
      >
        Переглянути заклади
        <ArrowRight />
      </Link>
    </section>
  );
}
