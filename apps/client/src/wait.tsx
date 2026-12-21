import { useState, useEffect } from 'react';
import { Timer } from 'lucide-react';
import {
  remainingWaitMs,
  waitReading,
  waitDesk,
  type WaitDesk,
  type Estimate,
} from '@underlocal/contracts/wait';
import { useCopy } from './prototype/locale';
import './wait.css';

export const waitEnabled = !!document.querySelector('meta[name="fynway-wait"]');
type Snapshot = {
  estimate: Estimate | null;
  desk?: Pick<WaitDesk, 'expectedVersion' | 'placeVersion' | 'canRevoke'>;
  failed?: boolean;
};
const empty: Snapshot = { estimate: null };

// Server time sets lifetime. Elapsed time is relative, never a comparison
// between device time and Kyiv time. A slow response cannot extend lifetime.
export function useWait(place: string, role?: 'team' | 'owner') {
  const [snapshot, set] = useState<Snapshot>(empty);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let controller: AbortController | undefined;
    let expires: number | undefined, poll: number | undefined;
    const path = role ? role + '/waits/' + place : 'places/' + place + '/wait';
    const stop = () => {
      controller?.abort();
      window.clearTimeout(expires);
      window.clearTimeout(poll);
    };
    const pause = () => {
      stop();
      set(empty);
    };
    async function refresh() {
      if (document.hidden || !navigator.onLine) {
        pause();
        return;
      }
      const task = new AbortController();
      controller = task;
      const start = performance.now(),
        wall = Date.now();
      try {
        const res = await fetch('/api/' + path, {
          cache: 'no-store',
          credentials: role ? 'same-origin' : 'omit',
          signal: AbortSignal.any([task.signal, AbortSignal.timeout(8000)]),
        });
        if (!res.ok) throw Error();
        const { data } = await res.json();
        if (task.signal.aborted) return;
        const report = role ? waitDesk.parse(data) : undefined;
        const { estimate, serverNow } = report ?? waitReading.parse(data);
        const desk = report
          ? {
              expectedVersion: report.expectedVersion,
              placeVersion: report.placeVersion,
              canRevoke: report.canRevoke,
            }
          : undefined;
        if (
          estimate &&
          (estimate.placeId !== place || estimate.observedAt > serverNow)
        )
          throw Error();
        const delay = estimate
          ? remainingWaitMs(
              estimate.expiresAt,
              serverNow,
              Math.max(performance.now() - start, Date.now() - wall),
            )
          : 0;
        window.clearTimeout(expires);
        set({ estimate: delay > 0 ? estimate : null, desk });
        if (delay > 0)
          expires = window.setTimeout(
            () => set({ estimate: null, desk }),
            delay,
          );
      } catch {
        if (task.signal.aborted) return;
        window.clearTimeout(expires);
        set({ estimate: null, failed: true });
      }
      if (!task.signal.aborted) poll = window.setTimeout(refresh, 30_000);
    }
    const resume = () => {
      pause();
      void refresh();
    };
    document.addEventListener('visibilitychange', resume);
    document.addEventListener('freeze', pause);
    document.addEventListener('resume', resume);
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    window.addEventListener('offline', pause);
    window.addEventListener('online', resume);
    resume();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', resume);
      document.removeEventListener('freeze', pause);
      document.removeEventListener('resume', resume);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('offline', pause);
      window.removeEventListener('online', resume);
    };
  }, [place, role, attempt]);
  return { ...snapshot, refresh: () => retry((n) => n + 1) };
}

export function WaitSummary({ estimate }: { estimate: Estimate }) {
  const { lang } = useCopy();
  const uk = lang === 'uk';
  const time = new Date(estimate.observedAt).toLocaleTimeString(
    uk ? 'uk-UA' : 'en-GB',
    { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' },
  );
  const source =
    estimate.source === 'team'
      ? uk
        ? 'Команда Fynway'
        : 'Fynway team'
      : uk
        ? 'Заклад'
        : 'Venue';
  return (
    <div className="wait-summary">
      <Timer aria-hidden="true" size={21} />
      <div>
        <strong>
          {estimate.minutes === 0
            ? uk
              ? 'Зараз без черги'
              : 'No queue reported'
            : uk
              ? 'У черзі близько ' + estimate.minutes + ' хв'
              : 'Queue · about ' + estimate.minutes + ' min'}
        </strong>
        <span>
          {source} · {uk ? 'оновлено о ' : 'updated at '}
          <time dateTime={estimate.observedAt}>{time}</time>
        </span>
        <small>
          {uk ? 'Час очікування може змінитися.' : 'Wait times can change.'}
        </small>
      </div>
    </div>
  );
}

export function WaitIndicator({ place }: { place: string }) {
  const { estimate } = useWait(place);
  return estimate ? <WaitSummary estimate={estimate} /> : null;
}
