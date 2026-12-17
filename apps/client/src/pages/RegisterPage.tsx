import { minPasswordLength, routes, type Locale } from '@underlocal/contracts';
import { ArrowRight, UserRoundPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { isLoggedIn, register } from '../api';
import { authError } from './authError';

export function RegisterPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const home = locale === 'uk' ? routes.home : routes.catalog[locale];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isLoggedIn()) return <Navigate to={home} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < minPasswordLength) {
      setError(`Пароль має містити щонайменше ${minPasswordLength} символів`);
      return;
    }
    if (password !== repeat) {
      setError('Паролі не збігаються');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await register(email, password);
      navigate(routes.verify[locale]);
    } catch (err) {
      setError(authError(err, 'Не вдалося зареєструватися. Спробуйте ще раз'));
      setSubmitting(false);
    }
  }

  return (
    <section className="quiet signin">
      <UserRoundPlus />
      <h1>Реєстрація</h1>
      <p>Створіть обліковий запис. Код підтвердження прийде на вашу пошту.</p>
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
            autoComplete="new-password"
            required
            minLength={minPasswordLength}
            aria-describedby="password-hint"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <small id="password-hint">
            Щонайменше {minPasswordLength} символів
          </small>
        </label>
        <label>
          Повторіть пароль
          <input
            type="password"
            name="password-repeat"
            autoComplete="new-password"
            required
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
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
          disabled={submitting || !email || !password || !repeat}
        >
          {submitting ? 'Надсилаємо код…' : 'Зареєструватися'}
          <ArrowRight />
        </button>
      </form>
      <p className="signin-alt">
        Уже маєте обліковий запис? <Link to={routes.login[locale]}>Увійти</Link>
      </p>
    </section>
  );
}
