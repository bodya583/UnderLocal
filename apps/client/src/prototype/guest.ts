import { clearCopies, retainCopies } from '../offline/storage';
import { useSyncExternalStore } from 'react';

const enabled =
  import.meta.env.VITE_GUEST_ACCOUNTS !== '0' &&
  import.meta.env.VITE_FAVOURITES !== '0';
type Account = {
  member: string;
  login: string;
  version: number;
  csrf: string;
  ids: string[];
  removed: string[];
};
type Action =
  | { kind: 'add' | 'remove'; id: string }
  | { kind: 'undo' | 'clear' }
  | { kind: 'import'; ids: string[]; consent: true };
type View = 'login' | 'register' | 'merge' | 'manage' | 'delete' | 'recovery';
type Status =
  | 'cloudSaved'
  | 'removedHere'
  | 'clearedHere'
  | 'restoredHere'
  | 'mergedSaved'
  | 'signedOut'
  | 'deletedGuest'
  | 'syncConflict'
  | 'syncFailed'
  | 'serverLimit'
  | 'lostSession'
  | 'missingSaved';
type Guest = {
  account?: Account;
  view?: View;
  candidate?: string;
  available: boolean;
  pending?: Action;
  busy?: boolean;
  offline?: boolean;
  notice?: Status;
  undo?: string[];
  error?:
    | 'wrongCode'
    | 'expiredCode'
    | 'lockedCode'
    | 'guestAuthFailed'
    | 'guestTaken'
    | 'guestWait'
    | 'guestUnavailable'
    | 'guestInvalid';
};
const requestedView =
  enabled &&
  location.pathname === '/saved' &&
  document.querySelector('meta[name="fynway-email"]')
    ? new URLSearchParams(location.search).get('auth')
    : null;
let state: Guest = {
  available: enabled,
  view:
    requestedView === 'register' || requestedView === 'login'
      ? requestedView
      : undefined,
};
let timer: number | undefined;
let generation = 0;
let channel: BroadcastChannel | undefined;
const listeners = new Set<() => void>();
function set(next: Guest) {
  if (state.account && next.account?.member !== state.account.member)
    clearCopies();
  else if (next.account && state.account?.ids !== next.account.ids)
    retainCopies(next.account.ids, !state.account);
  state = next;
  for (const fn of listeners) fn();
}
function notify(next: Guest, notice: Status) {
  window.clearTimeout(timer);
  set({ ...next, notice });
  if (!next.pending && !next.undo)
    timer = window.setTimeout(clearGuestNotice, 5000);
}
export function clearGuestNotice() {
  if (state.notice && !state.pending)
    set({ ...state, notice: undefined, undo: undefined });
}
export const session = () => state;
export function guestView(view?: View, candidate?: string) {
  if (state.busy) return;
  set({
    ...state,
    view,
    candidate: view ? (candidate ?? state.candidate) : undefined,
    error: undefined,
  });
}
async function request<T>(
  path: string,
  body?: unknown,
  csrf?: string,
): Promise<T> {
  const response = await fetch('/api/me/' + path, {
    cache: 'no-store',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(path.startsWith('email/') ? 30000 : 9000),
    ...(body
      ? {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf ?? '',
          },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.code ?? 'UNAVAILABLE');
  return result.data;
}
export { request as guestRequest };
async function sync() {
  if (!enabled || state.busy || document.hidden) return;
  const seq = ++generation;
  try {
    const account = await request<Account | null>('status');
    if (generation !== seq) return;
    if (!account) {
      if (state.account) notify({ available: true }, 'lostSession');
      else if (state.offline) set({ ...state, offline: false });
      return;
    }
    if (
      account.member !== state.account?.member ||
      account.csrf !== state.account.csrf
    ) {
      set({ available: true, account });
    } else if (account.version !== state.account.version) {
      const changed = { available: true, account };
      if (state.pending || state.view === 'merge')
        notify(changed, 'syncConflict');
      else set(changed);
    } else if (state.offline) set({ ...state, offline: false });
  } catch (e) {
    if (seq !== generation) return;
    if ((e as Error).message === 'NOT_FOUND') set({ available: false });
    else if (!state.offline) set({ ...state, offline: true });
  }
}
function subscribe(fn: () => void) {
  if (!enabled) return () => {};
  listeners.add(fn);
  if (listeners.size === 1) {
    try {
      channel = new BroadcastChannel('fynway-guest');
      channel.onmessage = () => {
        void sync();
      };
    } catch {
      /* Polling remains available. */
    }
    void sync();
    window.addEventListener('focus', sync);
    window.addEventListener('pageshow', sync);
    document.addEventListener('visibilitychange', sync);
    poll = window.setInterval(() => {
      if (state.account) void sync();
    }, 12000);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      channel?.close();
      channel = undefined;
      window.clearInterval(poll);
      window.removeEventListener('focus', sync);
      window.removeEventListener('pageshow', sync);
      document.removeEventListener('visibilitychange', sync);
    }
  };
}
let poll: number;
export function useGuest() {
  return useSyncExternalStore(subscribe, session);
}
export async function authenticate(
  action: 'login' | 'register' | 'logout' | 'delete' | 'email/verify',
  data: Record<string, unknown>,
  review = false,
) {
  if (state.busy) return;
  ++generation;
  set({ ...state, busy: true, error: undefined });
  try {
    if (action === 'logout' || action === 'delete') {
      await request(action, data, state.account?.csrf);
      notify(
        { available: true },
        action === 'logout' ? 'signedOut' : 'deletedGuest',
      );
    } else {
      const s = await request<{ csrfToken: string; user: unknown }>('session');
      if (s.user) throw Error('SESSION_EXPIRED');
      const login = await request<{ csrfToken: string }>(
        action,
        data,
        s.csrfToken,
      );
      const account = await request<Account>('saved');
      if (account.csrf !== login.csrfToken) throw Error('SESSION_EXPIRED');
      set({
        available: true,
        account,
        view: review ? 'merge' : undefined,
        candidate: state.candidate,
      });
    }
    channel?.postMessage('refresh');
  } catch (e) {
    const code = (e as Error).message;
    if (['SESSION_EXPIRED', 'CSRF_REJECTED', 'AUTH_REQUIRED'].includes(code)) {
      notify({ available: true }, 'lostSession');
      void sync();
      return;
    }
    set({
      ...state,
      busy: false,
      error:
        code === 'CODE_WRONG'
          ? 'wrongCode'
          : code === 'CODE_EXPIRED'
            ? 'expiredCode'
            : code === 'CODE_LOCKED'
              ? 'lockedCode'
              : code === 'INVALID_CREDENTIALS'
                ? 'guestAuthFailed'
                : code === 'LOGIN_UNAVAILABLE'
                  ? 'guestTaken'
                  : code === 'RATE_LIMITED'
                    ? 'guestWait'
                    : code === 'VALIDATION'
                      ? 'guestInvalid'
                      : 'guestUnavailable',
    });
  }
}
export async function writeGuest(change: Action) {
  const { account, busy } = state;
  if (!account || busy) return;
  ++generation;
  set({
    ...state,
    busy: true,
    notice: undefined,
    pending: undefined,
    error: undefined,
  });
  try {
    const result = await request<Account>(
      'saved',
      { ...change, expectedVersion: account.version },
      account.csrf,
    );
    if (result.member !== account.member) throw Error('SESSION_EXPIRED');
    const undo =
      (change.kind === 'clear' || change.kind === 'remove') &&
      result.version !== account.version
        ? account.ids
        : undefined;
    notify(
      { available: true, account: result, undo },
      (
        {
          add: 'cloudSaved',
          remove: 'removedHere',
          clear: 'clearedHere',
          undo: 'restoredHere',
          import: 'mergedSaved',
        } as const
      )[change.kind],
    );
    channel?.postMessage('refresh');
  } catch (e) {
    const code = (e as Error).message;
    if (
      [
        'AUTH_REQUIRED',
        'CSRF_REJECTED',
        'SESSION_EXPIRED',
        'FORBIDDEN',
      ].includes(code)
    ) {
      notify({ available: true }, 'lostSession');
      void sync();
    } else if (code === 'VERSION_CONFLICT') {
      notify({ available: true, account }, 'syncConflict');
      try {
        const seq = ++generation;
        const latest = await request<Account>('saved');
        if (seq === generation && latest.member === account.member)
          notify({ available: true, account: latest }, 'syncConflict');
      } catch {
        void sync();
      }
    } else if (code === 'LIST_FULL' || code === 'NOT_FOUND')
      notify(
        { available: true, account },
        code === 'LIST_FULL' ? 'serverLimit' : 'missingSaved',
      );
    else
      notify(
        { available: true, account, pending: change, offline: true },
        'syncFailed',
      );
  }
}
export function discardRetry() {
  set({ ...state, pending: undefined, notice: undefined });
}
