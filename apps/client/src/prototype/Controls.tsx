import { Brand } from '../Brand';
import {
  useId,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from 'react';
import {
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
import { CategoryArt, FoodIllustration } from './CategoryArt';
export { CategoryArt } from './CategoryArt';
import { useCopy } from './locale';

import { searchChoices, menuChoice, type Category } from './searchChoices';
export type Filters = SearchFilters & {
  averageBillMinMinor?: number | null;
  picks?: Category[];
  cityListings?: true;
  minRating?: number;
};
export const chosen = (value: Filters) =>
  value.picks ?? (value.category ? [value.category] : []);
export function withPicks(keys: Category[]) {
  const single = keys.length === 1 ? keys[0] : null;
  return {
    category: single && !menuChoice(single) ? single : null,
    picks: keys,
  };
}
export const blank: Filters = {
  cityListings: undefined,
  minRating: undefined,
  amenities: undefined,
  lateOpen: undefined,
  openAt: undefined,
  stationFood: undefined,
  dishQuery: undefined,
  itemPriceMaxMinor: undefined,
  dishRequirements: undefined,
  category: null,
  picks: [],
  include: [],
  exclude: [],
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
  illustrated = false,
  available,
}: Input & { hero?: boolean; illustrated?: boolean; available?: string[] }) {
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
      {searchChoices
        .filter(
          (c) => !available || menuChoice(c.key) || available.includes(c.key),
        )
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
              {hero || illustrated ? (
                <FoodIllustration kind={c.key} />
              ) : (
                <CategoryArt kind={c.key} />
              )}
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

// Keep pointer movement local. Only a completed gesture should refresh the
// catalogue preview. A ref also captures the last sample before React paints.
function useDragPreview(value: Filters, update: Input['update']) {
  const pending = useRef<Partial<Filters> | null>(null);
  const [preview, display] = useState<Partial<Filters> | null>(null);
  function stage(change: Partial<Filters>) {
    const last = pending.current ?? value;
    if (
      (Object.keys(change) as (keyof Filters)[]).every(
        (key) => last[key] === change[key],
      )
    )
      return;
    pending.current = change;
    display(change);
  }
  function finish(cancel: boolean) {
    const change = pending.current;
    pending.current = null;
    display(null);
    if (!cancel && change) update(change);
  }
  return { value: preview ? { ...value, ...preview } : value, stage, finish };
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
export const maxBill = 1_000_000;
export const quickMax = 500_000;
// Keep the everyday 0–1000 UAH range easy to reach on a narrow screen.
const knee = limits.averageBillMaxMinor.max;
const share = 0.6;
export function Budget({
  value: saved,
  update,
  max = maxBill,
}: Input & { max?: number }) {
  const { value, stage, finish } = useDragPreview(saved, update);
  const fraction = (n: number) =>
    n <= knee
      ? (share * n) / knee
      : share + ((1 - share) * Math.log(n / knee)) / Math.log(max / knee);
  const fromFraction = (f: number) =>
    f <= share
      ? (knee * f) / share
      : knee * (max / knee) ** ((f - share) / (1 - share));

  const copy = useCopy(),
    { t, price } = copy;
  const { step } = limits.averageBillMaxMinor;

  const maxLabel = (max / 100).toLocaleString(
    copy.lang === 'uk' ? 'uk-UA' : 'en-GB',
  );

  const low = value.averageBillMinMinor ?? 0,
    high = value.averageBillMaxMinor ?? max;
  const [typing, edit] = useState<{ side: number; raw: string } | null>(null);
  const drag = useRef<{
    id: number;
    side: number;
    low: number;
    locked: boolean;
    rect: DOMRect;
  } | null>(null);
  const control = useRef<HTMLDivElement>(null);
  function change(side: number, v: number, send = update) {
    const snapped = Math.round(v / step) * step;
    if (!side) {
      const next = Math.max(0, Math.min(snapped, high));
      send({ averageBillMinMinor: next || null });
    } else {
      const next = Math.min(max, Math.max(step, low, snapped));
      send({ averageBillMaxMinor: next });
    }
  }
  function pick(e: PointerEvent, begin = false) {
    if (!begin && drag.current?.id !== e.pointerId) return;
    const target = control.current!;
    const rect = drag.current?.rect ?? target.getBoundingClientRect();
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
        rect,
      };
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.locked) {
      if (Math.abs(amount - d.low) < step / 2) return;
      d.side = +(amount > d.low);
      d.locked = true;
    }
    change(d.side, amount, stage);
  }
  function stop(cancel: boolean, id?: number) {
    const d = drag.current;
    if (!d || (id !== undefined && d.id !== id)) return;
    drag.current = null;
    finish(cancel);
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
          <span className="reading">{budgetText(value, copy)}</span>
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
        onPointerUp={(e) => {
          pick(e);
          stop(false, e.pointerId);
        }}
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
              aria-label={t.bill + ' · ' + labels[i] + ' (' + t.currency + ')'}
              placeholder={i ? maxLabel : '0'}
              value={
                typing?.side === i
                  ? typing.raw
                  : (i && !value.averageBillMaxMinor) || !n
                    ? ''
                    : n === max
                      ? maxLabel
                      : String(n / 100)
              }
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                const raw =
                  Number(digits) > max / 100 ? String(max / 100) : digits;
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

function readingOffset(radius: number, angle: number) {
  const offset =
    radius >= 54 ? Math.min(42, radius - 21) : Math.max(44, radius + 17);
  return Math.sin(angle) > 0.5 ? -offset : offset;
}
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
  const guides = useId();
  const reading = readingOffset(radius, angle);
  const rotation = 'rotate(' + (angle * 180) / Math.PI + ' 100 100)';
  return (
    <>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle
          cx="100"
          cy="100"
          r="99"
          fill="#fff"
          fillOpacity=".07"
          stroke="white"
          strokeOpacity=".47"
          strokeWidth=".85"
        />
        <mask id={guides}>
          <rect width="200" height="200" fill="white" />
          <rect
            x="52"
            y={100 + reading - 13}
            width="96"
            height="26"
            rx="12"
            fill="black"
          />
        </mask>
        <g
          mask={'url(#' + guides + ')'}
          fill="none"
          stroke="white"
          strokeOpacity=".38"
          strokeDasharray="1.5 4"
          strokeLinecap="round"
          strokeWidth="1"
        >
          <circle cx="100" cy="100" r="33" />
          <circle cx="100" cy="100" r="82" />
        </g>
        <circle
          className="radius-disc"
          cx="100"
          cy="100"
          r="90"
          style={{ transform: 'scale(' + radius / 90 + ')' }}
          fill="white"
          fillOpacity=".16"
          stroke="white"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
        <g transform={rotation}>
          <path
            d={'M100 100h' + radius}
            stroke="white"
            strokeDasharray="1 4"
            strokeLinecap="round"
            strokeOpacity=".7"
            strokeWidth="1.25"
          />
          <g
            className="radius-disc"
            style={{ transform: 'translateX(' + radius + 'px)' }}
          >
            <circle
              cx="100"
              cy="100"
              r={Math.min(8.5, radius * 0.55)}
              fill="white"
            />
            <circle
              cx="100"
              cy="100"
              r={Math.min(3.2, radius * 0.21)}
              fill="#0a3cff"
            />
          </g>
        </g>
        <Brand variant="radar" />
      </svg>
      <span
        aria-hidden="true"
        className="amount"
        data-limited={limited}
        data-precise={display.length > 5}
        style={{
          fontSize:
            limited && display.length > 9
              ? Math.min(7, 105 / display.length) + 'cqw'
              : undefined,
          transform: 'translate(-50%,calc(-50% + ' + reading / 2 + 'cqw))',
        }}
      >
        {display}
      </span>
    </>
  );
}
function Distance({ value: saved, update }: Input) {
  const { value, stage, finish } = useDragPreview(saved, update);
  const { t, lang } = useCopy();
  const { min, step, max: initialScale } = limits.radiusMeters;
  const n = value.radiusMeters;
  const [typed, typeKm] = useState<string | null>(null);
  const checkpoint = useRef<number | null>(null);
  const [angle, rotate] = useState(-Math.PI / 5);
  const drag = useRef<{
    id: number;
    box: DOMRect;
    angle: number;
  } | null>(null);
  // Keep the scale steady under the finger, then fit it to the new value.
  const [scale, lockScale] = useState<number | null>(null);
  const extent = Math.max(initialScale, n ?? 0);
  const unit = 10 ** Math.floor(Math.log10(extent));
  const max = Math.min(
    Math.floor(Number.MAX_SAFE_INTEGER / step) * step,
    scale ??
      (extent <= unit
        ? unit
        : extent <= unit * 2
          ? unit * 2
          : extent <= unit * 5
            ? unit * 5
            : unit * 10),
  );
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
    update({
      radiusMeters:
        n === null
          ? by > 0
            ? min
            : max
          : Number.isSafeInteger(n + step * by)
            ? Math.max(10, n + step * by)
            : n,
    });
  function track(e: PointerEvent<HTMLDivElement>, start = false) {
    const target = e.currentTarget;
    if (start) {
      if (!e.isPrimary || e.button !== 0 || drag.current) return;
      e.preventDefault();
      target.focus({ preventScroll: true });
      target.setPointerCapture(e.pointerId);
      drag.current = {
        id: e.pointerId,
        box: target.getBoundingClientRect(),
        angle,
      };
      lockScale(max);
    }
    if (e.pointerId !== drag.current?.id) return;
    const { box } = drag.current;
    const dx = e.clientX - box.left - box.width / 2,
      dy = e.clientY - box.top - box.height / 2;
    const r = Math.hypot(dx, dy);
    if (r > 2) rotate(Math.atan2(dy, dx));
    const raw = (r / (box.width * 0.45)) * max;
    const ring = Math.round(raw / 1000) * 1000;
    const snapped =
      Math.abs(raw - ring) < 175 ? ring : Math.round(raw / step) * step;
    stage({ radiusMeters: Math.min(max, Math.max(min, snapped)) });
  }
  function stop(rollback: boolean, id?: number) {
    const d = drag.current;
    if (!d || (id !== undefined && d.id !== id)) return;
    drag.current = null;
    lockScale(null);
    finish(rollback);
    if (rollback) rotate(d.angle);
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
  // Leave room for the pin and handle at the smallest distances.
  const scaled = ((n ?? max) / max) * 90;
  const radius = scaled < 18 ? 9 + scaled / 2 : scaled;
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
      <div className="radar-control">
        <div
          className="radar"
          ref={dial}
          role="slider"
          tabIndex={0}
          aria-label={t.radius}
          aria-description={t.straight}
          aria-valuetext={display}
          aria-valuemin={10}
          aria-valuemax={max}
          aria-valuenow={n ?? max}
          onKeyDown={key}
          onPointerDown={(e) => track(e, true)}
          onPointerMove={(e) => track(e)}
          onPointerUp={(e) => {
            track(e);
            stop(false, e.pointerId);
          }}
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
        <label
          className="km-entry"
          style={{ top: 50 + readingOffset(radius, angle) / 2 + '%' }}
        >
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            aria-label={
              lang === 'uk'
                ? 'Ввести відстань у кілометрах'
                : 'Enter distance in kilometres'
            }
            value={
              typed ??
              (n === null
                ? ''
                : String(n / 1000).replace('.', lang === 'uk' ? ',' : '.'))
            }
            placeholder={lang === 'uk' ? '12,5' : '12.5'}
            onFocus={(e) => {
              checkpoint.current = n;
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const raw = e.target.value.trim().replace('.', ',');
              if (!/^\d*(,\d{0,2})?$/.test(raw)) return;
              const km = Number(raw.replace(',', '.'));
              const meters = Math.round(km * 1000);
              if (!Number.isSafeInteger(meters)) return;
              typeKm(raw.replace(',', lang === 'uk' ? ',' : '.'));
              update({ radiusMeters: meters || null });
            }}
            onBlur={() => typeKm(null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                update({ radiusMeters: checkpoint.current });
                e.currentTarget.blur();
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
          <span>{t.km}</span>
        </label>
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
