/// <reference types="vite/client" />
import {
  endpoints,
  venuePath,
  type EmailChallenge,
  type Venue,
} from '@underlocal/contracts';

const baseUrl = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');
const tokenKey = 'underlocal.token';
const challengeKey = 'underlocal.challenge';

export class ApiError extends Error {
  status: number;
  body: Record<string, unknown>;
  constructor(status: number, body: Record<string, unknown> = {}) {
    super('HTTP ' + status);
    this.status = status;
    this.body = body;
  }
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = sessionStorage.getItem(tokenKey);
  if (token && !path.startsWith('/auth/'))
    headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(baseUrl + path, { ...options, headers });
  if (!response.ok) {
    if (response.status === 401 && token === sessionStorage.getItem(tokenKey))
      logout();
    throw new ApiError(
      response.status,
      await response.json().catch(() => ({})),
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export function isLoggedIn() {
  return sessionStorage.getItem(tokenKey) !== null;
}

export function logout() {
  sessionStorage.removeItem(tokenKey);
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/** Виклик, що чекає на код із листа: зберігаємо, щоб пережити перезавантаження. */
export function pendingChallenge(): EmailChallenge | null {
  try {
    return JSON.parse(sessionStorage.getItem(challengeKey) ?? 'null');
  } catch {
    return null;
  }
}

async function startChallenge(path: string, email: string, password: string) {
  const challenge = await post<EmailChallenge>(path, { email, password });
  sessionStorage.setItem(challengeKey, JSON.stringify(challenge));
  return challenge;
}

/** Пароль правильний: сервер надсилає код на пошту. */
export const login = (email: string, password: string) =>
  startChallenge(endpoints.login, email, password);

/** Новий обліковий запис: сервер надсилає код підтвердження. */
export const register = (email: string, password: string) =>
  startChallenge(endpoints.register, email, password);

export async function verifyCode(code: string) {
  const challenge = pendingChallenge();
  if (!challenge) throw new ApiError(410);
  const { token } = await post<{ token: string }>(endpoints.verifyCode, {
    challengeId: challenge.challengeId,
    code,
  });
  sessionStorage.removeItem(challengeKey);
  sessionStorage.setItem(tokenKey, token);
  return token;
}

export async function resendCode() {
  const challenge = pendingChallenge();
  if (!challenge) throw new ApiError(410);
  const next = await post<EmailChallenge>(endpoints.resendCode, {
    challengeId: challenge.challengeId,
  });
  sessionStorage.setItem(challengeKey, JSON.stringify(next));
  return next;
}

export const getVenues = () => request<Venue[]>(endpoints.venues);
export const getVenue = (slug: string) => request<Venue>(venuePath(slug));
