import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  canNotify,
  noticeReply,
  type NoticeCommand,
  type NoticeState,
  type NoticeTopic,
} from '@underlocal/contracts/notices';
import { useOffline } from './offline/boot';
export const noticesOffered =
  !!document.querySelector(
    'meta[name="fynway-notifications"][content="local"]',
  ) && import.meta.env.VITE_FAVOURITES !== '0';
type Language = 'uk' | 'en';
type Marker = 'on' | 'pending' | 'revoked' | 'expired' | 'starting';
type Permission = NotificationPermission | 'unsupported';
type Problem = 'network' | 'storage' | 'dismissed' | 'delivery' | 'invalid';
type Model = {
  device: NoticeState;
  busy: boolean;
  issue?: Problem;
  permission: Permission;
  pending: boolean;
};
const storeKey = 'fynway.notifications.v1';
const tag = 'fynway-catalogue';
function permission(): Permission {
  if (
    !window.isSecureContext ||
    !('serviceWorker' in navigator) ||
    !navigator.locks ||
    typeof Notification === 'undefined' ||
    typeof Notification.requestPermission !== 'function' ||
    typeof ServiceWorkerRegistration === 'undefined' ||
    !ServiceWorkerRegistration.prototype.showNotification
  )
    return 'unsupported';
  return Notification.permission;
}
function marker() {
  try {
    return localStorage.getItem(storeKey);
  } catch {
    return null;
  }
}
function mark(value: Marker) {
  try {
    localStorage.setItem(storeKey, value);
    return marker() === value;
  } catch {
    return false;
  }
}
const language = (): Language => {
  try {
    return localStorage.getItem('fynway.locale.v1') === 'en' ? 'en' : 'uk';
  } catch {
    return document.documentElement.lang === 'en' ? 'en' : 'uk';
  }
};
let model: Model = {
  device: { status: 'off' },
  permission: 'unsupported',
  busy: false,
  pending: false,
};
const listeners = new Set<() => void>();
function set(change: Partial<Model>) {
  model = { ...model, ...change };
  for (const l of listeners) l();
}
function watch(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
async function send(cmd: NoticeCommand) {
  const response = await fetch('/api/notifications/device', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'origin',
    headers: { 'Content-Type': 'application/json', 'X-Fynway-Device': 'v1' },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('unavailable');
  return noticeReply.parse((await response.json()).data);
}
async function registration() {
  const reg = await navigator.serviceWorker?.getRegistration('/');
  return reg?.active?.scriptURL === location.origin + '/fynway-sw.js' &&
    reg.active.state === 'activated'
    ? reg
    : undefined;
}
async function closeExisting() {
  try {
    const reg = await registration();
    for (const item of (await reg?.getNotifications({ tag })) ?? [])
      item.close();
  } catch {
    /* The browser may have already withdrawn permission. */
  }
}
async function serialized(run: () => Promise<void>) {
  try {
    if (navigator.locks) await navigator.locks.request(storeKey, run);
    else await run();
  } catch {
    set({ issue: 'network' });
  }
}
function retire() {
  mark('pending');
  set({ pending: true, device: { status: 'revoked' }, issue: undefined });
  void closeExisting();
}
async function revoke(reason: 'user' | 'permission' | 'invalid') {
  if (!model.pending) retire();
  await send({ action: 'revoke', reason });
  mark('revoked');
  set({ pending: false, issue: reason === 'invalid' ? 'invalid' : undefined });
}
export async function disableNotices() {
  if (model.busy) return;
  set({ busy: true });
  retire();
  await serialized(() => revoke('user'));
  set({ busy: false });
}
export async function enableNotices(topic: NoticeTopic) {
  if (model.busy || model.pending) return;
  const p = permission();
  if (p === 'denied' || p === 'unsupported') {
    set({ permission: p });
    return;
  }
  set({ busy: true, issue: undefined });
  try {
    // The only permission prompt. Keep it in the actual button event.
    const allowed =
      p === 'granted' ? p : await Notification.requestPermission();
    set({ permission: permission() });
    if (allowed !== 'granted') {
      if (allowed === 'default') set({ issue: 'dismissed' });
      return;
    }
    await serialized(async () => {
      if (permission() !== 'granted' || marker() === 'pending') return;
      if (!(await registration())) {
        set({ issue: 'invalid' });
        return;
      }
      const updating = model.device.status === 'active';
      if (!updating && !mark('starting')) {
        set({ issue: 'storage' });
        return;
      }
      const answer = await send(
        updating
          ? { action: 'preferences', lang: language(), topic }
          : { action: 'subscribe', consent: true, lang: language(), topic },
      );
      // With cookies blocked a subscription cannot be used or managed.
      const { state } = updating ? answer : await send({ action: 'status' });
      if (marker() === 'pending' || permission() !== 'granted')
        return revoke('permission');
      if (state.status !== 'active') {
        mark('revoked');
        set({ device: state, issue: 'storage' });
        return;
      }
      if (!mark('on')) return revoke('invalid');
      set({ device: state, issue: undefined, pending: false });
    });
  } catch {
    set({ permission: permission(), issue: 'delivery' });
  } finally {
    set({ busy: false });
  }
}
async function sync(status: ReturnType<typeof useOffline>['status']) {
  const p = permission();
  set({ permission: p });
  if (model.busy) return;
  const current = marker();
  if (current === 'pending' || (model.pending && current !== 'revoked'))
    return revoke('user');
  if (model.pending) set({ pending: false, issue: undefined });
  if (current !== 'on' && current !== 'starting') {
    set({
      device: {
        status:
          current === 'revoked' || current === 'expired' ? current : 'off',
      },
    });
    return;
  }
  if (p !== 'granted') return revoke('permission');
  if (status === 'failed') return revoke('invalid');
  if (status !== 'ready' || document.hidden) return;
  const reg = await registration();
  if (!reg) return revoke('invalid');
  const lang = language();
  const { state, delivery } = await send(
    current === 'starting' ? { action: 'status' } : { action: 'check', lang },
  );
  if (marker() === 'pending' || permission() !== 'granted')
    return revoke('permission');
  if (state.status !== 'active') {
    mark(state.status === 'expired' ? 'expired' : 'revoked');
    set({
      device: state,
      issue: state.status === 'off' ? 'invalid' : undefined,
    });
    await closeExisting();
    return;
  }
  if (current === 'starting' && !mark('on')) return revoke('invalid');
  set({ device: state, issue: undefined });
  if (
    !delivery ||
    marker() !== 'on' ||
    document.hidden ||
    delivery.lang !== language() ||
    !canNotify(Date.now(), null, Date.parse(delivery.expires))
  )
    return;
  try {
    await reg.showNotification('Fynway', {
      body:
        delivery.lang === 'uk'
          ? 'У каталозі є оновлення. Переглянути зміни.'
          : 'The catalogue has updates. View changes.',
      tag,
      lang: delivery.lang,
      data: { id: delivery.id },
      icon: '/fynway-192.png',
      silent: true,
    });
    if (marker() !== 'on') await closeExisting();
  } catch (e) {
    if (permission() !== 'granted') return revoke('permission');
    if (
      e instanceof DOMException &&
      ['InvalidStateError', 'NotAllowedError'].includes(e.name)
    )
      return revoke('invalid');
    set({ issue: 'delivery' });
  }
}
export function useNotices(lang: Language, opened: boolean) {
  const { status } = useOffline();
  const state = useSyncExternalStore(watch, () => model);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!noticesOffered) return;
    let disposed = false;
    const refresh = () => {
      if (!disposed) void serialized(() => sync(status));
    };
    const storage = (e: StorageEvent) => {
      if (e.key === storeKey || e.key === 'fynway.locale.v1' || e.key === null)
        refresh();
    };
    // Locale persistence runs in a parent effect. Read the committed language.
    const start = setTimeout(refresh, 0);
    const timer = setInterval(() => {
      if (marker() && !document.hidden) refresh();
    }, 300000);
    let listener: PermissionStatus | undefined;
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((p) => {
        if (!disposed) {
          listener = p;
          p.addEventListener('change', refresh);
        }
      })
      .catch(() => {});
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      clearTimeout(start);
      clearInterval(timer);
      listener?.removeEventListener('change', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [lang, opened, status, attempt]);
  return {
    ...state,
    unconfirmed:
      noticesOffered &&
      state.device.status === 'off' &&
      (marker() === 'on' || marker() === 'starting'),
    ready: status === 'ready',
    permission:
      status === 'failed' || status === 'hidden'
        ? ('unsupported' as const)
        : state.permission,
    retry: () => retry((n) => n + 1),
  };
}
