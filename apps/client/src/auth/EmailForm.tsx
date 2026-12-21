import { useEffect, useState, type FormEvent } from 'react';
import { useCopy } from '../prototype/locale';
import { authenticate, guestRequest, guestView } from '../prototype/guest';
import { CodeInput } from './CodeInput';
import { PasswordStrength } from './PasswordStrength';
import { authCopy, minPasswordLength } from './authCopy';
import './email.css';

export const mailMode = document.querySelector<HTMLMetaElement>(
  'meta[name="fynway-email"]',
)?.content;
type Challenge = { challengeId: string; email: string; resendIn: number };
export function EmailForm({
  signup,
  merge,
}: {
  signup: boolean;
  merge: boolean;
}) {
  const { lang, t } = useCopy(),
    uk = lang === 'uk',
    c = authCopy(lang);
  const [challenge, setChallenge] = useState<Challenge>();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [wait, countdown] = useState(0);
  const emailOnly =
    signup || !!document.querySelector('meta[name=fynway-sprint]');
  const [needsSender, setNeedsSender] = useState(
    !!document.querySelector('meta[name=fynway-mail-setup]'),
  );
  async function refreshSender() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch('/mail-status.json', {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok && (await response.json()).ready) {
        document.querySelector('meta[name=fynway-mail-setup]')?.remove();
        setNeedsSender(false);
        setError('');
      } else
        setError(uk ? 'Пошту ще не підключено.' : 'Email setup still pending.');
    } catch {
      setError(uk ? 'Перевірте з’єднання.' : 'Check your connection.');
    } finally {
      setBusy(false);
    }
  }
  const [email, change] = useState('');
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => countdown(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  async function begin(resend = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const session = await guestRequest<{ csrfToken: string }>('session');
      const next = await guestRequest<Challenge>(
        'email/' + (resend ? 'resend' : signup ? 'register' : 'login'),
        resend ? { challengeId: challenge?.challengeId } : { email, password },
        session.csrfToken,
      );
      setPassword('');
      setCode('');
      setChallenge(next);
      countdown(next.resendIn);
      guestView(signup ? 'register' : 'login');
    } catch (reason) {
      const key = (reason as Error).message;
      const errors: Record<string, string> = {
        INVALID_CREDENTIALS: c.errors.credentials,
        LOGIN_UNAVAILABLE: c.errors.taken,
        CODE_EXPIRED: c.errors.expired,
        VALIDATION: c.errors.invalid,
        RATE_LIMITED: c.errors.wait(),
        MAIL_FAILED: c.errors.mail,
        MAIL_SETUP_REQUIRED: uk
          ? 'Спершу підключіть пошту Fynway на комп’ютері.'
          : 'Connect the Fynway mailbox on your computer first.',
      };
      setError(errors[key] ?? t.guestUnavailable);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (challenge) {
      void authenticate(
        'email/verify',
        { challengeId: challenge.challengeId, code },
        merge,
      );
      return;
    }
    if (!emailOnly && !email.includes('@')) {
      void authenticate('login', { login: email, password }, merge);
      return;
    }
    if (signup && password !== new FormData(e.currentTarget).get('repeat')) {
      setError(c.mismatch);
      return;
    }
    void begin();
  }
  return (
    <form onSubmit={submit} aria-busy={busy}>
      {challenge ? (
        <>
          <p>
            {mailMode === 'local' ? (
              uk ? (
                'Код для тестового профілю збережено на цьому ПК в папці користувача .fynway/mail.'
              ) : (
                'Find the test code in .fynway/mail in your desktop home folder.'
              )
            ) : (
              <>
                {c.codeSent} <b>{challenge.email}</b>.
              </>
            )}{' '}
            {c.codeValid}
          </p>
          <CodeInput
            key={challenge.challengeId}
            t={c}
            value={code}
            onChange={setCode}
          />
          <button className="primary" disabled={busy || !/^\d{6}$/.test(code)}>
            {c.confirm}
          </button>
          <div className="email-actions">
            <button
              type="button"
              disabled={busy || wait > 0}
              onClick={() => void begin(true)}
            >
              {wait ? c.resendIn(wait) : c.resend}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setChallenge(undefined);
                setError('');
                guestView(signup ? 'register' : 'login');
              }}
            >
              {c.changeEmail}
            </button>
          </div>
        </>
      ) : (
        <>
          {needsSender && (
            <p role="status" className="mail-setup">
              {uk
                ? 'Надсилання кодів на пошту ще не налаштоване.'
                : 'Email delivery is not configured yet.'}{' '}
              {location.origin === 'http://127.0.0.1:4180' ? (
                <a href="/setup-mail" target="_blank" rel="noopener noreferrer">
                  {uk ? 'Підключити Gmail' : 'Connect Gmail'}
                </a>
              ) : uk ? (
                'Відкрийте налаштування пошти на комп’ютері, де запущено Fynway.'
              ) : (
                'Set up mail on the computer running Fynway.'
              )}{' '}
              <button type="button" disabled={busy} onClick={refreshSender}>
                {uk ? 'Перевірити ще раз' : 'Check again'}
              </button>
            </p>
          )}
          {mailMode === 'local' && (
            <small>
              {uk
                ? 'Локальний режим. Введіть тестову пошту й окремий пароль. Лист залишиться на цьому ПК.'
                : 'Local preview. Use a test address and a unique password. Mail stays on this computer.'}
            </small>
          )}
          <label>
            {emailOnly
              ? c.email
              : uk
                ? 'Електронна пошта або логін'
                : 'Email or username'}
            <input
              name="login"
              type={emailOnly ? 'email' : 'text'}
              value={email}
              onChange={(e) => change(e.target.value.trim())}
              autoComplete="username"
              autoCapitalize="none"
              maxLength={254}
              required
            />
          </label>
          <label>
            {c.password}
            <input
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={signup ? 'new-password' : 'current-password'}
              minLength={signup ? minPasswordLength : 1}
              maxLength={128}
              required
            />
          </label>
          {signup && (
            <>
              <PasswordStrength password={password} t={c} id="strength" />
              <label>
                {c.repeat}
                <input
                  name="repeat"
                  type="password"
                  autoComplete="new-password"
                  required
                  maxLength={128}
                />
              </label>
            </>
          )}
          <button
            className="primary"
            disabled={
              busy || (needsSender && (emailOnly || email.includes('@')))
            }
          >
            {busy ? c.sendingCode : signup ? c.register : c.login}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="guest-error">
          {error}
        </p>
      )}
    </form>
  );
}
