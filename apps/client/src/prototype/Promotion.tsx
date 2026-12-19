import { useEffect, useId, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { PlaceSummary } from '@underlocal/contracts/fynway';
import {
  promotionReading,
  samplePlace,
  type Slot,
} from '@underlocal/contracts/promotion';
import { adCopy } from '../promotion';
import { useCopy } from './locale';
import { story } from './guide';

// Short display lease, including network time. A failed refresh removes the
// placement. A slow request cannot hold a cancelled campaign on screen.
function usePlacement(scope: string) {
  const [shown, show] = useState<{ scope: string; slot: Slot }>();
  useEffect(() => {
    if (!scope) return;
    let controller: AbortController | undefined;
    let expiry: number | undefined;
    let refresh: number | undefined;
    function reset() {
      controller?.abort();
      window.clearTimeout(refresh);
      window.clearTimeout(expiry);
      show(undefined);
    }
    async function load() {
      const request = new AbortController();
      controller = request;
      const started = performance.now();
      try {
        const result = await fetch('/api/promotions/match', {
          method: 'POST',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: scope,
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(4000)]),
        });
        if (!result.ok) throw Error();
        const { slot, serverNow } = promotionReading.parse(
          (await result.json()).data,
        );
        if (request.signal.aborted) return;
        if (!slot) return reset();
        const remaining =
          Math.min(15000, Date.parse(slot.end) - Date.parse(serverNow)) -
          (performance.now() - started);
        if (remaining <= 0) return reset();
        show({ scope, slot });
        window.clearTimeout(expiry);
        expiry = window.setTimeout(reset, remaining);
        if (remaining > 10500) refresh = window.setTimeout(load, 10000);
      } catch {
        if (!request.signal.aborted) reset();
      }
    }
    function sync() {
      reset();
      if (!document.hidden && navigator.onLine) void load();
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    window.addEventListener('offline', reset);
    return () => {
      reset();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', reset);
    };
  }, [scope]);
  return shown?.scope === scope ? shown.slot : null;
}

type Props = {
  places: PlaceSummary[];
  catalogVersion: string;
  open: (target: 'menu' | 'detail', id: string) => void;
};
export function Promotion({ places, catalogVersion, open }: Props) {
  const { lang } = useCopy();
  const copy = adCopy[lang];
  const description = useId();
  const placeIds = places
    .map((p) => p.id)
    .filter((id) => samplePlace.test(id))
    .sort();
  const slot = usePlacement(
    placeIds.length ? JSON.stringify({ placeIds, catalogVersion }) : '',
  );
  const place = places.find((p) => p.id === slot?.placeId);
  if (
    !slot ||
    !place ||
    (slot.creative === 'menu-v1' && place.menuKind !== 'structured')
  )
    return null;
  const name = story(place, lang).title;
  return (
    <aside
      className="paid-placement"
      aria-label={copy.label + ' · ' + copy.sample}
    >
      <div className="paid-caption">
        <span>{copy.label}</span>
        {copy.sample}
      </div>
      <button
        type="button"
        aria-label={[copy.label, name, copy[slot.creative]].join(' · ')}
        aria-describedby={description}
        onClick={() =>
          open(slot.creative === 'menu-v1' ? 'menu' : 'detail', place.id)
        }
      >
        <strong>{name}</strong>
        <span>
          {copy[slot.creative]}
          <ArrowRight aria-hidden="true" />
        </span>
      </button>
      <p id={description}>{copy.why}</p>
    </aside>
  );
}
