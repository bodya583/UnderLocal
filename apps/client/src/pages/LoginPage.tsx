import { Link } from 'react-router';
import { LockKeyhole, ArrowRight } from 'lucide-react';
export function LoginPage() {
  return (
    <section className="quiet">
      <LockKeyhole />
      <h1>Вхід</h1>
      <p>
        У деморежимі вхід недоступний. Переглядати заклади можна без облікового
        запису.
      </p>
      <Link className="primary" to="/">
        Перейти до каталогу
        <ArrowRight />
      </Link>
    </section>
  );
}
