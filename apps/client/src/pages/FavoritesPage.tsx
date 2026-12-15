import { Link } from 'react-router';
import { Bookmark, ArrowRight } from 'lucide-react';
export function FavoritesPage() {
  return (
    <section className="quiet">
      <Bookmark />
      <h1>Обране</h1>
      <p>Тут поки порожньо. У деморежимі заклади не зберігаються.</p>
      <Link className="primary" to="/">
        Переглянути заклади
        <ArrowRight />
      </Link>
    </section>
  );
}
