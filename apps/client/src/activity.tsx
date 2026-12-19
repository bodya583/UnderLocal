import { useEffect, useState } from 'react';
import {
  activityVenue,
  type ActivityKind,
  activityDays,
  activityMinimum,
} from '@underlocal/contracts/activity';
import { useCopy } from './prototype/locale';
import './activity.css';

const offered = !!document.querySelector(
  'meta[name="fynway-activity"][content="consent"]',
);
const key = 'fynway.activity-pilot.v1';
let disabledForPage = false;
const blocked = () =>
  navigator.doNotTrack === '1' ||
  (navigator as Navigator & { globalPrivacyControl?: boolean })
    .globalPrivacyControl === true;
function allowed() {
  if (!offered || disabledForPage || blocked()) return false;
  try {
    return sessionStorage.getItem(key) === 'on';
  } catch {
    return false;
  }
}
const recent = new Set<string>();
const pending = new Set<AbortController>();

export function ActivityChoice() {
  const { lang } = useCopy(),
    uk = lang === 'uk';
  const [enabled, choose] = useState(allowed);
  const [failed, fail] = useState(false);
  if (!offered) return null;
  function change(on: boolean) {
    if (!on) {
      for (const task of pending) task.abort();
      recent.clear();
    }
    try {
      if (on) sessionStorage.setItem(key, 'on');
      else sessionStorage.removeItem(key);
      disabledForPage = false;
      choose(allowed());
      fail(false);
    } catch {
      disabledForPage = true;
      choose(false);
      fail(true);
    }
  }
  return (
    <div className="activity-choice">
      <label>
        <span>{uk ? 'Ділитися статистикою дій' : 'Share activity counts'}</span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled && !blocked()}
          disabled={blocked()}
          onChange={(e) => change(e.currentTarget.checked)}
          aria-describedby="activity-explanation"
        />
      </label>
      <p id="activity-explanation">
        {uk
          ? 'У цій вкладці можна дозволити підрахунок відкриттів картки, меню й натискань «Маршрут». Заклад побачить денні підсумки без вашого імені, запитів чи геолокації.'
          : 'Allow counts of profile views, menu opens and directions clicks in this tab. The venue sees daily counts without your name, search terms or location.'}
      </p>
      <p>
        {uk
          ? 'Локальна перевірка на прикладах. Зберігаємо поточну добу й попередні ' +
            activityDays +
            ' днів. Приховуємо від 1 до ' +
            (activityMinimum - 1) +
            ' дій. Можна вимкнути будь-коли.'
          : 'Local pilot for sample venues. We keep today and the previous ' +
            activityDays +
            ' days. Counts of 1–' +
            (activityMinimum - 1) +
            ' are hidden. Turn off at any time.'}
      </p>
      {blocked() && (
        <p>
          {uk
            ? 'Збір вимкнено за налаштуваннями браузера.'
            : 'Disabled by your browser privacy settings.'}
        </p>
      )}
      {failed && (
        <p role="alert">
          {uk
            ? 'Не вдалося зберегти вибір. Збір вимкнено.'
            : 'Could not save your choice. Collection is off.'}
        </p>
      )}
    </div>
  );
}

export function recordActivity(placeId: string, kind: ActivityKind) {
  if (
    typeof AbortSignal.any !== 'function' ||
    typeof AbortSignal.timeout !== 'function' ||
    !allowed() ||
    document.hidden ||
    !navigator.onLine ||
    !activityVenue.safeParse(placeId).success
  )
    return;
  const slot = placeId + '/' + kind;
  if (recent.has(slot)) return;
  recent.add(slot);
  window.setTimeout(() => recent.delete(slot), 60000);
  const controller = new AbortController();
  pending.add(controller);
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(4000),
  ]);
  // No referrer, no event data on the request that checks role cookies.
  const options = {
    method: 'POST',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal,
  } as const;
  void fetch('/api/activity/permit', {
    ...options,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ consent: true }),
  })
    .then(async (response) => {
      if (!response.ok) return;
      const { data } = await response.json();
      if (signal.aborted || !allowed() || typeof data?.permit !== 'string')
        return;
      await fetch('/api/activity/count', {
        ...options,
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          'X-Activity-Permit': data.permit,
        },
        body: JSON.stringify({ placeId, kind }),
      });
    })
    .catch(() => {
      /* Measurement is best effort. Do not retry or interrupt discovery. */
    })
    .finally(() => pending.delete(controller));
}

export function useProfileActivity(
  placeId: string,
  kind: 'profile' | 'menu' | null,
) {
  useEffect(() => {
    if (!kind || !allowed() || document.hidden) return;
    const timer = window.setTimeout(() => recordActivity(placeId, kind), 700);
    const cancel = () => window.clearTimeout(timer);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      cancel();
      document.removeEventListener('visibilitychange', cancel);
    };
  }, [placeId, kind]);
}
