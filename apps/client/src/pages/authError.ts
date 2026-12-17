import { ApiError } from '../api';
import type { AuthCopy } from './authCopy';

/** Повідомлення для помилок входу, реєстрації та коду. */
export function authError(
  err: unknown,
  t: AuthCopy,
  fallback: keyof Pick<
    AuthCopy['errors'],
    'login' | 'register' | 'verify' | 'resend'
  >,
) {
  const e = t.errors;
  if (!(err instanceof ApiError)) return e[fallback];
  const { status, body } = err;
  if (status === 401) return e.credentials;
  if (status === 409) return e.taken;
  if (status === 410) return e.expired;
  if (status === 429 && 'resendIn' in body)
    return e.wait(
      typeof body.resendIn === 'number' ? body.resendIn : undefined,
    );
  if (status === 429) return e.locked;
  if (status === 502) return e.mail;
  if (status === 400 && body.attemptsLeft === 0) return e.noAttempts;
  if (status === 400 && typeof body.attemptsLeft === 'number')
    return e.wrongCode(body.attemptsLeft);
  if (status === 400 && body.error === 'Invalid email') return e.badEmail;
  if (status === 400) return e.invalid;
  return e[fallback];
}
