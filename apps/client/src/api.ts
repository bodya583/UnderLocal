/// <reference types="vite/client" />
import { endpoints, venuePath, type Venue } from '@underlocal/contracts';

const baseUrl = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');
const tokenKey = 'underlocal.token';

export class ApiError extends Error {
  status: number;
  constructor(status: number) {
    super('HTTP ' + status);
    this.status = status;
  }
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = sessionStorage.getItem(tokenKey);
  if (token && path !== endpoints.login)
    headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(baseUrl + path, { ...options, headers });
  if (!response.ok) {
    if (response.status === 401 && token === sessionStorage.getItem(tokenKey))
      logout();
    throw new ApiError(response.status);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export function isLoggedIn() {
  return sessionStorage.getItem(tokenKey) !== null;
}

export function logout() {
  sessionStorage.removeItem(tokenKey);
}

export async function login(email: string, password: string) {
  const { token } = await request<{ token: string }>(endpoints.login, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  sessionStorage.setItem(tokenKey, token);
  return token;
}

export const getVenues = () => request<Venue[]>(endpoints.venues);
export const getVenue = (slug: string) => request<Venue>(venuePath(slug));
