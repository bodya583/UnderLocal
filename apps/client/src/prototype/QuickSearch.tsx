import { useState, useRef, useLayoutEffect } from 'react';
import { ArrowLeft, ArrowRight, Map as MapIcon, Search, X } from 'lucide-react';
import { Budget, Choices, Controls, withPicks, type Filters } from './Controls';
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
  const { t } = useCopy();
  const [step, go] = useState(0);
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
      <div className="progress-head">
        {step > 0 ? (
          <button
            className="prev-step"
            onClick={() => go(step - 1)}
            aria-label={t.back}
          >
            <ArrowLeft />
          </button>
        ) : (
          <span />
        )}
        <div
          className="stages"
          role="progressbar"
          aria-label={t.quick}
          aria-valuetext={t.stepLabel + ' ' + (step + 1) + ' / 3'}
          aria-valuenow={step + 1}
          aria-valuemin={1}
          aria-valuemax={3}
        >
          {[0, 1, 2].map((i) => (
            <span key={i} className={i <= step ? 'reached' : ''} />
          ))}
        </div>
        <button className="skip-step" onClick={skip}>
          {t.guestSkip}
        </button>
      </div>
      <div className="stage" data-step={step} key={step}>
        <h1 ref={heading} tabIndex={-1} id="screen-start">
          {[t.home, t.budgetTitle, t.radiusTitle][step]}
        </h1>
        <p>{[t.intro, t.budgetNote, t.dragRadar][step]}</p>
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
              <Budget value={value} update={update} />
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
        <button
          className={'submit browse' + (step === 2 ? ' last' : '')}
          data-return="submit"
          onClick={() => show(value)}
        >
          <MapIcon />
          {t.submit}
        </button>
      </div>
    </section>
  );
}
