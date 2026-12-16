import { useSyncExternalStore } from 'react';
import { clearCopies, readCopies, refreshCopies } from './storage';

type Prompt = Event & { prompt: () => Promise<void> };
const enabled =
  !!document.querySelector('meta[name="fynway-offline"]') &&
  import.meta.env.VITE_FAVOURITES !== '0';
const url = '/fynway-sw.js';
const listeners = new Set<() => void>();
type State = {
  status: 'hidden' | 'pending' | 'ready' | 'failed';
  prompt?: Prompt;
};
let state: State = { status: 'hidden' };
function update(change: Partial<State>) {
  state = { ...state, ...change };
  for (const fn of listeners) fn();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useOffline() {
  return useSyncExternalStore(subscribe, () => state);
}
export async function install() {
  const event = state.prompt;
  update({ prompt: undefined });
  await event?.prompt();
}
export async function register() {
  update({ status: 'pending' });
  try {
    const registration = await navigator.serviceWorker.register(url, {
      scope: '/',
      updateViaCache: 'none',
    });
    const waiting =
      registration.installing ?? registration.waiting ?? registration.active;
    if (waiting && waiting.state !== 'activated')
      await new Promise<void>((resolve, reject) => {
        const check = () => {
          if (waiting.state === 'activated') resolve();
          if (waiting.state === 'redundant') reject();
        };
        waiting.addEventListener('statechange', check);
        check();
      });
    if (registration.active?.state !== 'activated') throw Error();
    if (!(await caches.match('/offline.html'))) {
      await registration.unregister();
      throw Error();
    }
    update({ status: 'ready' });
    function refresh() {
      if (navigator.onLine) void refreshCopies();
    }
    refresh();
    window.addEventListener('online', refresh);
    window.setInterval(readCopies, 30000);
  } catch {
    update({ status: 'failed' });
  }
}

async function disable() {
  clearCopies();
  try {
    const previous = await navigator.serviceWorker.getRegistration('/');
    if (previous?.active?.scriptURL === location.origin + url)
      await previous.unregister();
    for (const key of await caches.keys())
      if (key.startsWith('fynway-shell-')) await caches.delete(key);
  } catch {
    /* Recovery worker also retires on its next browser update. */
  }
}

if (window.isSecureContext && 'serviceWorker' in navigator) {
  if (enabled) {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      update({ prompt: event as Prompt });
    });
    window.addEventListener('appinstalled', () =>
      update({ prompt: undefined }),
    );
    void register();
  } else if (/^\/(?:explore|saved)?$/.test(location.pathname)) void disable();
}
