export type Session = { user: { id: string } | null; csrfToken: string };
export type Issue = { code: string; fields?: { path: string; code: string }[] };
export async function request<T>(
  path: string,
  session?: Session,
  body?: unknown,
  method = 'POST',
  role: 'team' | 'owner' = 'team',
): Promise<{ data: T; meta?: { hasMore: boolean; total: number } }> {
  const r = await fetch('/api/' + role + '/' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    ...(body !== undefined
      ? {
          method,
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': session?.csrfToken ?? '',
          },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const json = await r.json();
  if (!r.ok) throw json.error ?? { code: 'NETWORK' };
  return json;
}
