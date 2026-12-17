import { routes, type Locale } from '@underlocal/contracts';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { ApiError, isLoggedIn, login } from '../api';

export function LoginPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const home = locale === 'uk' ? routes.home : routes.catalog[locale];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isLoggedIn()) return <Navigate to={home} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(home, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? 'Неправильний email або пароль'
          : 'Не вдалося увійти. Спробуйте ще раз',
      );
      setSubmitting(false);
    }
  }

  return (
    <section className="quiet signin">
      <LockKeyhole />
      <h1>Вхід</h1>
      <p>Увійдіть, щоб переглянути каталог закладів.</p>
      <form onSubmit={handleSubmit} noValidate>
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Пароль
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="primary"
          type="submit"
          disabled={submitting || !email || !password}
        >
          {submitting ? 'Входимо…' : 'Увійти'}
          <ArrowRight />
        </button>
      </form>
    </section>
  );
}
