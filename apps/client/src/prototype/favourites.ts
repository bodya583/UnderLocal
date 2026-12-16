import {
  useGuest,
  session,
  guestView,
  writeGuest,
  clearGuestNotice,
  discardRetry,
} from './guest';
import { retainCopies } from '../offline/storage';
import { useSyncExternalStore } from 'react';
import { uuid } from '@underlocal/contracts/fynway';

export const favouritesEnabled = import.meta.env.VITE_FAVOURITES !== '0';
const key = 'fynway.favourites.v1';
const limit = 3;
type Message =
  | 'addedHere'
  | 'removedHere'
  | 'clearedHere'
  | 'restoredHere'
  | 'savedLimit'
  | 'listUpdated';
type State = {
  ids: readonly string[];
  memory: boolean;
  damaged: boolean;
  notice?: Message;
  previous?: readonly string[];
};
const empty: State = { ids: [], memory: false, damaged: false };
let snapshot: State | undefined;
const listeners = new Set<() => void>();
let timeout: number | undefined;
const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

// The storage boundary accepts only canonical public identifiers. Never hydrate a card from storage.
function readList(): State {
  if (!favouritesEnabled) return empty;
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { ...(snapshot ?? empty), memory: true };
  }
  if (raw === null) return empty;
  const invalid = { ...empty, damaged: true };
  if (raw.length > 16384) return invalid;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return invalid;
    const ids = [
      ...new Set(
        parsed.filter(
          (v): v is string =>
            typeof v === 'string' && uuid.safeParse(v).success,
        ),
      ),
    ];
    return {
      ...empty,
      ids: ids.slice(0, limit),
      damaged: ids.length !== parsed.length || ids.length > limit,
    };
  } catch {
    return invalid;
  }
}
function current() {
  return (snapshot ??= readList());
}
function update(next: State) {
  snapshot = next;
  for (const fn of listeners) fn();
}
function refresh() {
  const before = current();
  if (before.memory) return;
  const now = readList();
  if (
    now.memory ||
    now.damaged !== before.damaged ||
    !same(now.ids, before.ids)
  )
    update(now);
}
function storage(event: StorageEvent) {
  if (event.key === key || event.key === null) refresh();
}
function subscribe(fn: () => void) {
  if (!favouritesEnabled) return () => {};
  listeners.add(fn);
  if (listeners.size === 1) {
    window.addEventListener('storage', storage);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    refresh();
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.removeEventListener('storage', storage);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    }
  };
}
export function useLocal() {
  return useSyncExternalStore(subscribe, current);
}
export function useFavourites() {
  const local = useLocal(),
    guest = useGuest();
  return guest.account
    ? {
        ids: guest.account.ids,
        notice: guest.notice,
        previous: guest.undo,
        memory: false,
        damaged: false,
      }
    : guest.notice
      ? { ...local, notice: guest.notice, previous: undefined }
      : local;
}
export function dismissNotice() {
  clearGuestNotice();
  clearLocalNotice();
}
function clearLocalNotice() {
  window.clearTimeout(timeout);
  const { ids, memory, damaged } = current();
  update({ ids, memory, damaged });
}
function announce(next: State, message: Message, previous?: readonly string[]) {
  window.clearTimeout(timeout);
  update({ ...next, notice: message, previous });
  if (!previous) timeout = window.setTimeout(clearLocalNotice, 3500);
}
type Change =
  | { kind: 'add' | 'remove'; id: string }
  | { kind: 'clear' | 'undo'; expected: readonly string[] };
function commit(change: Change) {
  refresh();
  const state = current();
  const { ids } = state;
  let next: readonly string[],
    message: Message,
    previous: readonly string[] | undefined;
  if ('id' in change) {
    if (!uuid.safeParse(change.id).success) return;
    const adding = change.kind === 'add';
    if (ids.includes(change.id) === adding) return;
    if (adding && ids.length >= limit) {
      if (session().available && !session().offline) {
        clearLocalNotice();
        guestView('register', change.id);
        return;
      }
      announce(state, 'savedLimit');
      return;
    }
    next = adding ? [...ids, change.id] : ids.filter((id) => id !== change.id);
    message = adding ? 'addedHere' : 'removedHere';
    if (!adding) previous = ids;
  } else {
    if (!same(change.expected, ids)) {
      announce(state, 'listUpdated');
      return;
    }
    if (change.kind === 'undo') {
      if (!state.previous) return;
      next = state.previous;
      message = 'restoredHere';
    } else {
      next = [];
      previous = ids.length ? ids : undefined;
      message = 'clearedHere';
    }
  }
  let memory = state.memory;
  if (!memory)
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {
      memory = true;
    }
  if (next.length < ids.length) retainCopies(next);
  announce({ ids: next, memory, damaged: false }, message, previous);
}
// Re-read inside the lock so a stale tab applies its intent to the latest list.
export function changeSaved(change: Change) {
  if (!favouritesEnabled) return;
  const { account, pending } = session();
  if (account) {
    if ('expected' in change && change.expected !== account.ids) return;
    if (pending) discardRetry();
    void writeGuest('id' in change ? change : { kind: change.kind });
    return;
  }
  clearGuestNotice();
  try {
    if (navigator.locks) {
      void navigator.locks
        .request(key, () => commit(change))
        .catch(() => commit(change));
      return;
    }
  } catch {
    /* Storage can be denied together with browser locks. */
  }
  commit(change);
}
