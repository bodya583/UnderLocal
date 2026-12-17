import { codeLength, routes, type Locale } from '@underlocal/contracts';
import { ArrowLeft, ArrowRight, MailCheck, RotateCw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { isLoggedIn, pendingChallenge, resendCode, verifyCode } from '../api';
import { CodeInput } from '../components/CodeInput';
import { authCopy } from './authCopy';
import { authError } from './authError';

export function VerifyPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const t = authCopy(locale);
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

  const complete = new RegExp(`^\\d{${codeLength}}$`).test(code);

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
      setError(authError(err, t, 'verify'));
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
      setNotice(t.resent);
    } catch (err) {
      setError(authError(err, t, 'resend'));
    }
  }

  return (
    <section className="quiet signin verify">
      <MailCheck />
      <h1>{t.codeTitle}</h1>
      <p>
        {t.codeSent} <strong>{challenge.email}</strong>. {t.codeValid}
      </p>
      <form onSubmit={handleSubmit} noValidate>
        <CodeInput value={code} onChange={setCode} t={t} />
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
          disabled={submitting || !complete}
        >
          {submitting ? t.checking : t.confirm}
          <ArrowRight />
        </button>
        <button
          className="secondary"
          type="button"
          onClick={handleResend}
          disabled={wait > 0}
        >
          <RotateCw />
          {wait > 0 ? t.resendIn(wait) : t.resend}
        </button>
      </form>
      <p className="signin-alt">
        <Link to={routes.login[locale]}>
          <ArrowLeft />
          {t.changeEmail}
        </Link>
      </p>
    </section>
  );
}
