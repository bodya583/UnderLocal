import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { routes, type Locale } from '@underlocal/contracts';
import { isLoggedIn } from '../api';

export function RequireAuth({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return isLoggedIn() ? (
    children
  ) : (
    <Navigate to={routes.login[locale]} replace />
  );
}
