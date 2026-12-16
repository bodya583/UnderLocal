import { useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import {
  categories,
  limits,
  type Filters as SearchFilters,
} from '@underlocal/contracts/fynway';
import {
  ReceiptText,
  Radar,
  ChevronRight,
  LayoutGrid,
  RotateCcw,
  LocateFixed,
  Check,
} from 'lucide-react';
import { CategoryArt } from './CategoryArt';
export { CategoryArt } from './CategoryArt';
import { useCopy } from './locale';

export type Category = NonNullable<SearchFilters['category']>;
export type Filters = SearchFilters & {
  averageBillMinMinor?: number | null;
  picks?: Category[];
};
export const chosen = (value: Filters) =>
  value.picks ?? (value.category ? [value.category] : []);
export function withPicks(keys: Category[]) {
  return { category: keys.length === 1 ? keys[0] : null, picks: keys };
}
export const blank: Filters = {
  category: null,
  picks: [],
  averageBillMinMinor: null,
  averageBillMaxMinor: null,
  radiusMeters: null,
  origin: null,
  q: '',
};
type Input = { value: Filters; update: (changes: Partial<Filters>) => void };

export function Choices({
  value,
  update,
  hero = false,
  available,
}: Input & { hero?: boolean; available?: string[] }) {
  const { lang, t } = useCopy();
  const keys = chosen(value);
  return (
    <div className={hero ? 'cuisines' : 'choices'}>
      {!hero && (
        <button
          aria-pressed={!keys.length}
          onClick={() => update(withPicks([]))}
        >
          <LayoutGrid />
          {t.all}
        </button>
      )}
      {categories
        .filter((c) => !available || available.includes(c.key))
        .map((c) => {
          const active = keys.includes(c.key);
          return (
            <button
              key={c.key}
              aria-pressed={active}
              data-category={c.key}
              onClick={() =>
                update(
                  withPicks(
                    active ? keys.filter((k) => k !== c.key) : [...keys, c.key],
                  ),
                )
              }
            >
              <CategoryArt kind={c.key} />
              <span>{c.label[lang]}</span>
              {active && hero && (
                <i className="picked">
                  <Check />
                </i>
              )}
            </button>
          );
        })}
    </div>
  );
}

function Reading({ value }: { value: string }) {
  return (
    <span className="reading" key={value}>
      {value}
    </span>
  );
}

export function budgetText(
  filters: Filters,
  { price, t }: ReturnType<typeof useCopy>,
) {
  const low = filters.averageBillMinMinor,
    high = filters.averageBillMaxMinor;
  if (low && high)
    return (
      price(low)
        .replace(/[^\d\s,.]/g, '')
        .trim() +
      ' – ' +
      price(high)
    );
  if (low) return t.fromBill + ' ' + price(low);
  return high ? t.cap + ' ' + price(high) : t.limit;
}
export const maxBill = 2_000_000;
// Keep the everyday 0–1000 UAH range easy to reach on a narrow screen.
const knee = limits.averageBillMaxMinor.max;
const share = 0.6;
const fraction = (n: number) =>
  n <= knee
    ? (share * n) / knee
    : share + ((1 - share) * Math.log(n / knee)) / Math.log(maxBill / knee);
const fromFraction = (f: number) =>
  f <= share
    ? (knee * f) / share
    : knee * (maxBill / knee) ** ((f - share) / (1 - share));
export function Budget({ value, update }: Input) {
  const copy = useCopy(),
    { t, price } = copy;
  const { step } = limits.averageBillMaxMinor;
  const max = maxBill;

  const low = value.averageBillMinMinor ?? 0,
    high = value.averageBillMaxMinor ?? max;
  const [typing, edit] = useState<{ side: number; raw: string } | null>(null);
  const drag = useRef<{
    id: number;
    side: number;
    low: number;
    locked: boolean;
    cap: Filters['averageBillMaxMinor'];
  } | null>(null);
  const control = useRef<HTMLDivElement>(null);
  function change(side: number, v: number) {
    const snapped = Math.round(v / step) * step;
    if (!side)
      update({
        averageBillMinMinor: Math.max(0, Math.min(snapped, high)) || null,
      });
    else
      update({
        averageBillMaxMinor: Math.min(max, Math.max(step, low, snapped)),
      });
  }
  function pick(e: PointerEvent, begin = false) {
    const target = control.current!;
    const rect = target.getBoundingClientRect();
    const position = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left - 14) / (rect.width - 28)),
    );
    const amount = fromFraction(position);
    if (begin) {
      if (!e.isPrimary || e.button !== 0 || drag.current) return;
      e.preventDefault();
      const side = +(low === high && Math.abs(amount - low) < step / 2
        ? e.clientY > rect.top + rect.height / 2
        : Math.abs(position - fraction(high)) <=
            Math.abs(position - fraction(low)) &&
          (low !== high || amount >= low));
      target.querySelectorAll('input')[side].focus({ preventScroll: true });
      target.setPointerCapture(e.pointerId);
      drag.current = {
        id: e.pointerId,
        side,
        low,
        locked:
          low !== high || Math.abs(e.clientY - rect.top - rect.height / 2) > 4,
        cap: value.averageBillMaxMinor,
      };
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.locked) {
      if (Math.abs(amount - d.low) < step / 2) return;
      d.side = +(amount > d.low);
      d.locked = true;
    }
    change(d.side, amount);
  }
  function stop(cancel: boolean, id?: number) {
    const d = drag.current;
    if (!d || (id !== undefined && d.id !== id)) return;
    drag.current = null;
    if (cancel)
      update({
        averageBillMinMinor: d.low || null,
        averageBillMaxMinor: d.cap,
      });
    if (control.current?.hasPointerCapture(d.id))
      control.current.releasePointerCapture(d.id);
  }
  const active = low !== 0 || value.averageBillMaxMinor !== null;
  const labels = [t.fromBill, t.cap];
  const amounts = [low, high];
  return (
    <section className="scale budget price-band">
      <div className="labelrow">
        <h2>
          <ReceiptText />
          {t.bill}
        </h2>
        <span className="amount">
          <Reading value={budgetText(value, copy)} />
        </span>
        {active && (
          <button
            className="remove"
            aria-label={t.remove + ' · ' + t.bill}
            onClick={() =>
              update({ averageBillMinMinor: null, averageBillMaxMinor: null })
            }
          >
            <RotateCcw />
          </button>
        )}
      </div>
      {active && <p className="hint">{t.unknown}</p>}
      <div
        className="range-line"
        ref={control}
        onPointerDown={(e) => pick(e, true)}
        onPointerMove={(e) => pick(e)}
        onPointerUp={(e) => stop(false, e.pointerId)}
        onPointerCancel={(e) => stop(true, e.pointerId)}
        onLostPointerCapture={(e) => stop(true, e.pointerId)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && drag.current) {
            e.preventDefault();
            e.stopPropagation();
            stop(true);
          }
        }}
      >
        <div className="rail" aria-hidden="true">
          <div
            className="range-fill"
            style={{
              transform:
                'translateX(' +
                fraction(low) * 100 +
                '%) scaleX(' +
                (fraction(high) - fraction(low)) +
                ')',
            }}
          />
          {amounts.map((n, i) => (
            <svg
              className="range-thumb"
              viewBox="-16 -16 32 32"
              focusable="false"
              key={i}
              style={{
                transform:
                  'translate(calc(' +
                  fraction(n) * 100 +
                  'cqw - 50%), -50%)' +
                  (fraction(high) - fraction(low) < 0.092
                    ? ' translateY(' + (i ? 10 : -10) + 'px) scale(.78)'
                    : ''),
              }}
            >
              <circle r="16" fill="#0834c4" />
              <circle r="14" fill="white" />
              <circle r="8" fill="var(--blue)" />
            </svg>
          ))}
        </div>
        {amounts.map((n, i) => (
          <input
            key={i}
            type="range"
            min={i ? Math.max(low, step) : 0}
            max={i ? max : high}
            step={step}
            value={n}
            aria-label={t.bill + ' · ' + labels[i]}
            aria-valuetext={
              i && !value.averageBillMaxMinor ? t.limit : price(n)
            }
            onChange={(e) => change(i, e.target.valueAsNumber)}
          />
        ))}
      </div>
      <div className="bounds">
        {amounts.map((n, i) => (
          <label key={i}>
            {labels[i]}
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              aria-label={t.bill + ' · ' + labels[i] + ' (' + t.currency + ')'}
              placeholder={i ? '∞' : '0'}
              value={
                typing?.side === i
                  ? typing.raw
                  : (i && !value.averageBillMaxMinor) || !n
                    ? ''
                    : String(n / 100)
              }
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const raw = e.target.value.replace(/\D/g, '');
                edit({ side: i, raw });
              }}
              onBlur={() => {
                if (typing?.side === i) {
                  if (i && !typing.raw) update({ averageBillMaxMinor: null });
                  else change(i, Math.min(max, Number(typing.raw) * 100));
                }
                edit(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') {
                  edit(null);
                  e.preventDefault();
                  e.stopPropagation();
                }
                if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                  e.preventDefault();
                  edit(null);
                  change(i, n + (e.key === 'ArrowUp' ? step : -step));
                }
              }}
            />
            {t.currency}
          </label>
        ))}
      </div>
    </section>
  );
}

// Polar positions are decorative. The sweep starts at twelve o'clock.
// Its x control points are 1/3 and 2/3, so time maps directly to t.
const blips = (
  [
    [0.083, 52],
    [0.148, 27],
    [0.213, 75],
    [0.318, 48],
    [0.394, 78],
    [0.515, 69],
    [0.605, 80],
    [0.702, 55],
    [0.773, 15],
    [0.838, 78],
    [0.906, 39],
  ] as const
).map(([t, distance]) => {
  const progress =
    3 * (1 - t) * (1 - t) * t * 0.28 + 3 * (1 - t) * t * t * 0.72 + t ** 3;
  const angle = 2 * Math.PI * progress;
  return {
    distance,
    style: {
      left: 50 + (Math.sin(angle) * distance) / 2 + '%',
      top: 50 - (Math.cos(angle) * distance) / 2 + '%',
      animationDelay: 'calc(' + (t - 1) + ' * var(--period))',
    },
  };
});

function RadarFace({
  radius,
  angle,
  display,
  limited,
}: {
  radius: number;
  angle: number;
  display: string;
  limited: boolean;
}) {
  const { t } = useCopy();
  // Leave the drag handle clear when it crosses the lower readout.
  const handleY = Math.sin(angle) * radius;
  const moveReadout =
    handleY > 14 && handleY < 54 && Math.abs(Math.cos(angle) * radius) < 42;
  return (
    <>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth=".65">
          {[18, 36, 54, 72, 90].map((r) => (
            <circle key={r} cx="100" cy="100" r={r} />
          ))}
          {Array.from({ length: 60 }, (_, i) => (
            <path
              key={i}
              transform={'rotate(' + i * 6 + ' 100 100)'}
              d={i % 5 === 0 ? 'M100 3V8' : 'M100 4V6'}
            />
          ))}
        </g>
        <g
          className="radius-disc"
          style={{ transform: 'scale(' + radius / 90 + ')' }}
        >
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="#4e9cff"
            fillOpacity=".2"
            stroke="#aae2ff"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          {limited && (
            <circle
              className="ring-pulse"
              cx="100"
              cy="100"
              r="90"
              fill="none"
              stroke="white"
              strokeWidth="4"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
      </svg>
      <div aria-hidden="true" className="radar-scan">
        <div className="radar-beam" />
        {blips.map(({ distance, style }, i) => (
          <i
            className="blip"
            key={i}
            style={style}
            data-visible={distance + 3 <= radius}
          />
        ))}
      </div>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <g className="ring-labels" textAnchor="middle">
          {[1, 2, 3, 4, 5].map((km) => (
            <text key={km} x="100" y={100 - km * 18 + 2.6}>
              {km} {t.km}
            </text>
          ))}
        </g>
        <circle
          cx="100"
          cy="100"
          r="3.4"
          fill="white"
          stroke="var(--deep)"
          strokeWidth="1.4"
        />
        <g transform={'rotate(' + (angle * 180) / Math.PI + ' 100 100)'}>
          <circle
            className="radius-disc"
            style={{ transform: 'translateX(' + radius + 'px)' }}
            cx="100"
            cy="100"
            r="5.4"
            fill="white"
            stroke="#0a3cff"
            strokeWidth="2"
          />
        </g>
      </svg>
      <span className="amount" data-lower={moveReadout} aria-hidden="true">
        {display}
      </span>
    </>
  );
}
function Distance({ value, update }: Input) {
  const { t, lang } = useCopy();
  const { min, max, step } = limits.radiusMeters;
  const n = value.radiusMeters;
  const [angle, rotate] = useState(-0.72);
  const drag = useRef<{
    id: number;
    before: number | null;
    angle: number;
  } | null>(null);
  const dial = useRef<HTMLDivElement>(null);
  const display =
    n === null
      ? t.limit
      : (n / 1000).toLocaleString(lang === 'uk' ? 'uk-UA' : 'en-GB') +
        ' ' +
        t.km;
  const adjust = (v: number | null) =>
    update({
      radiusMeters: v === null ? null : Math.min(max, Math.max(min, v)),
    });
  const delta = (by: number) =>
    adjust(n === null ? (by > 0 ? min : max) : n + step * by);
  function track(e: PointerEvent<HTMLDivElement>, start = false) {
    const target = e.currentTarget;
    if (start) {
      if (!e.isPrimary || e.button !== 0 || drag.current) return;
      e.preventDefault();
      target.focus({ preventScroll: true });
      target.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, before: n, angle };
    }
    if (e.pointerId !== drag.current?.id) return;
    const box = target.getBoundingClientRect();
    const dx = e.clientX - box.left - box.width / 2,
      dy = e.clientY - box.top - box.height / 2;
    const r = Math.hypot(dx, dy);
    if (r > 2) rotate(Math.atan2(dy, dx));
    const raw = (r / (box.width * 0.45)) * max;
    const ring = Math.round(raw / 1000) * 1000;
    adjust(Math.abs(raw - ring) < 175 ? ring : Math.round(raw / step) * step);
  }
  function stop(rollback: boolean, id?: number) {
    const d = drag.current;
    if (!d || (id !== undefined && d.id !== id)) return;
    drag.current = null;
    if (rollback) {
      adjust(d.before);
      rotate(d.angle);
    }
    if (dial.current?.hasPointerCapture(d.id))
      dial.current.releasePointerCapture(d.id);
  }
  function key(e: KeyboardEvent) {
    switch (e.key) {
      case 'Escape':
        if (!drag.current) return;
        stop(true);
        e.stopPropagation();
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        delta(1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        delta(-1);
        break;
      case 'Home':
        adjust(min);
        break;
      case 'End':
        adjust(max);
        break;
      case 'Delete':
        adjust(null);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  const radius = ((n ?? max) / max) * 90;
  return (
    <section className="scale distance sweep">
      <div className="labelrow">
        <h2>
          <Radar />
          {t.radius}
        </h2>
        {n !== null && (
          <button
            className="remove"
            aria-label={t.remove + ' · ' + t.radius}
            onClick={() => adjust(null)}
          >
            <RotateCcw />
          </button>
        )}
      </div>
      <p className="hint">{t.dragRadar}</p>
      <div className="radar-control">
        <div
          className="radar"
          ref={dial}
          role="slider"
          tabIndex={0}
          aria-label={t.radius}
          aria-description={t.straight}
          aria-valuetext={display}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={n ?? max}
          onKeyDown={key}
          onPointerDown={(e) => track(e, true)}
          onPointerMove={(e) => track(e)}
          onPointerUp={(e) => stop(false, e.pointerId)}
          onPointerCancel={(e) => stop(true, e.pointerId)}
          onLostPointerCapture={(e) => stop(true, e.pointerId)}
        >
          <RadarFace
            radius={radius}
            angle={angle}
            display={display}
            limited={n !== null}
          />
        </div>
      </div>
    </section>
  );
}
export function Controls({
  point,
  onlyDistance,
  ...props
}: Input & { point: () => void; onlyDistance?: boolean }) {
  const { t } = useCopy();
  return (
    <>
      {!onlyDistance && <Budget {...props} />}
      <Distance {...props} />
      <button
        onClick={point}
        className={'point' + (props.value.origin ? ' is-set' : '')}
        data-return="point"
      >
        {props.value.origin ? <Check /> : <LocateFixed />}
        {props.value.origin ? t.chosen : t.choose}
        <ChevronRight />
      </button>
    </>
  );
}
