import { minPasswordLength, routes, type Locale } from '@underlocal/contracts';
import { ArrowRight, UserRoundPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { isLoggedIn, register } from '../api';
import { PasswordStrength } from '../components/PasswordStrength';
import { authCopy } from './authCopy';
import { authError } from './authError';

export function RegisterPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const t = authCopy(locale);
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
      setError(t.shortPassword);
      return;
    }
    if (password !== repeat) {
      setError(t.mismatch);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await register(email, password);
      navigate(routes.verify[locale]);
    } catch (err) {
      setError(authError(err, t, 'register'));
      setSubmitting(false);
    }
  }

  return (
    <section className="quiet signin">
      <UserRoundPlus />
      <h1>{t.registerTitle}</h1>
      <p>{t.registerLead}</p>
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
        <div className="field">
          <label>
            {t.password}
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={minPasswordLength}
              aria-describedby="password-strength"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <PasswordStrength password={password} t={t} id="password-strength" />
        </div>
        <label>
          {t.repeat}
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
          {submitting ? t.sendingCode : t.register}
          <ArrowRight />
        </button>
      </form>
      <p className="signin-alt">
        {t.haveAccount} <Link to={routes.login[locale]}>{t.login}</Link>
      </p>
    </section>
  );
}
