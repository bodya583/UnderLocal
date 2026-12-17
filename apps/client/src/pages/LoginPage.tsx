import { routes, type Locale } from '@underlocal/contracts';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { isLoggedIn, login } from '../api';
import { authCopy } from './authCopy';
import { authError } from './authError';

export function LoginPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const t = authCopy(locale);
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
      navigate(routes.verify[locale]);
    } catch (err) {
      setError(authError(err, t, 'login'));
      setSubmitting(false);
    }
  }

  return (
    <section className="quiet signin">
      <LockKeyhole />
      <h1>{t.loginTitle}</h1>
      <p>{t.loginLead}</p>
      <form onSubmit={handleSubmit} noValidate>
        <label>
          {t.email}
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
          {t.password}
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
          {submitting ? t.loggingIn : t.login}
          <ArrowRight />
        </button>
      </form>
      <p className="signin-alt">
        {t.noAccount} <Link to={routes.register[locale]}>{t.toRegister}</Link>
      </p>
    </section>
  );
}
