import { useEffect, useState, useRef, useLayoutEffect } from 'react';
import { ArrowLeft, ArrowRight, Map as MapIcon, Search, X } from 'lucide-react';
import {
  quickMax,
  Budget,
  Choices,
  Controls,
  withPicks,
  type Filters,
} from './Controls';
import { useCopy } from './locale';

export function QuickSearch({
  value,
  update,
  show,
  point,
  available,
}: {
  value: Filters;
  update: (changes: Partial<Filters>) => void;
  show: (v: Filters) => void;
  point: () => void;
  available?: string[];
}) {
  useLayoutEffect(() => {
    if (
      (value.averageBillMaxMinor ?? 0) > quickMax ||
      (value.averageBillMinMinor ?? 0) > quickMax
    )
      update({
        averageBillMinMinor:
          Math.min(value.averageBillMinMinor ?? 0, quickMax) || null,
        averageBillMaxMinor: value.averageBillMaxMinor ? quickMax : null,
      });
  }, [value, update]);
  const { t } = useCopy();
  const [step, go] = useState(0);
  useEffect(() => {
    // Fetch only the local renderer while the user chooses a budget, without mounting a map or requesting tiles.
    if (step !== 1 || !navigator.onLine) return;
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (!connection?.saveData && !connection?.effectiveType?.includes('2g')) {
      void import('./VectorMap').catch(() => {});
    }
  }, [step]);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  function skip() {
    if (step === 2) {
      show({ ...value, radiusMeters: null });
      return;
    }
    update(
      step === 0
        ? withPicks([])
        : { averageBillMinMinor: null, averageBillMaxMinor: null },
    );
    go(step + 1);
  }
  return (
    <section className="journey">
      {step > 0 && (
        <button
          className="prev-step"
          onClick={() => go(step - 1)}
          aria-label={t.back}
        >
          <ArrowLeft />
        </button>
      )}
      <div className="stage" data-step={step} key={step}>
        <h1 ref={heading} tabIndex={-1} id="screen-start">
          {[t.home, t.budgetTitle, t.radiusTitle][step]}
        </h1>
        {value.q && (
          <button className="query" onClick={() => update({ q: '' })}>
            <Search />
            {value.q}
            <X />
          </button>
        )}
        {step === 0 ? (
          <Choices available={available} value={value} update={update} hero />
        ) : (
          <div className="instrument">
            {step === 1 ? (
              <Budget max={quickMax} value={value} update={update} />
            ) : (
              <Controls
                onlyDistance
                point={point}
                value={value}
                update={update}
              />
            )}
          </div>
        )}
      </div>
      <div className="journey-actions">
        {step < 2 && (
          <button className="next-step" onClick={() => go(step + 1)}>
            {t.nextStep}
            <ArrowRight />
          </button>
        )}
        {step === 2 && (
          <button
            className="submit last"
            data-return="submit"
            onClick={() => show(value)}
          >
            <MapIcon />
            {t.submit}
          </button>
        )}
        <button className="skip-step" onClick={skip}>
          {t.guestSkip}
        </button>
      </div>
    </section>
  );
}
