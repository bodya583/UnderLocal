import { codeLength, routes, type Locale } from '@underlocal/contracts';
import { ArrowLeft, ArrowRight, MailCheck, RotateCw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { isLoggedIn, pendingChallenge, resendCode, verifyCode } from '../api';
import { authError } from './authError';

export function VerifyPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const home = locale === 'uk' ? routes.home : routes.catalog[locale];
  const [challenge, setChallenge] = useState(pendingChallenge);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [wait, setWait] = useState(challenge?.resendIn ?? 0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  if (isLoggedIn()) return <Navigate to={home} replace />;
  if (!challenge) return <Navigate to={routes.login[locale]} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await verifyCode(code);
      navigate(home, { replace: true });
    } catch (err) {
      setError(authError(err, 'Не вдалося перевірити код. Спробуйте ще раз'));
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    try {
      const next = await resendCode();
      setChallenge(next);
      setWait(next.resendIn);
      setCode('');
      setNotice('Новий код надіслано');
    } catch (err) {
      setError(authError(err, 'Не вдалося надіслати код. Спробуйте ще раз'));
    }
  }

  return (
    <section className="quiet signin verify">
      <MailCheck />
      <h1>Код із пошти</h1>
      <p>
        Ми надіслали {codeLength}-значний код на{' '}
        <strong>{challenge.email}</strong>. Він дійсний 10 хвилин.
      </p>
      <form onSubmit={handleSubmit} noValidate>
        <label>
          Код підтвердження
          <input
            className="code-input"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={codeLength}
            required
            autoFocus
            value={code}
            onChange={(e) =>
              setCode(e.target.value.replace(/\D/g, '').slice(0, codeLength))
            }
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="form-notice" role="status">
            {notice}
          </p>
        )}
        <button
          className="primary"
          type="submit"
          disabled={submitting || code.length !== codeLength}
        >
          {submitting ? 'Перевіряємо…' : 'Підтвердити'}
          <ArrowRight />
        </button>
        <button
          className="secondary"
          type="button"
          onClick={handleResend}
          disabled={wait > 0}
        >
          <RotateCw />
          {wait > 0
            ? `Надіслати ще раз через ${wait} с`
            : 'Надіслати код ще раз'}
        </button>
      </form>
      <p className="signin-alt">
        <Link to={routes.login[locale]}>
          <ArrowLeft />
          Змінити email
        </Link>
      </p>
    </section>
  );
}
