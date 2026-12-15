import { useRef, type PointerEvent, type KeyboardEvent } from 'react';
import { categories, limits, type Filters } from '@underlocal/contracts/fynway';
import { Food, Icon } from './art';
import { useCopy } from './locale';

export const blank: Filters = {
  category: null,
  averageBillMaxMinor: null,
  radiusMeters: null,
  origin: null,
  q: '',
};
type Input = { value: Filters; update: (changes: Partial<Filters>) => void };
type Scale = 'averageBillMaxMinor' | 'radiusMeters';

export function Choices({ value, update }: Input) {
  const { lang } = useCopy();
  return (
    <div className="choices">
      {categories.map((c) => {
        const active = value.category === c.key;
        return (
          <button
            key={c.key}
            aria-pressed={active}
            onClick={() => update({ category: active ? null : c.key })}
          >
            <span className="disc">
              <Food kind={c.key} />
              {active && (
                <span className="tick">
                  <Icon name="check" size={17} />
                </span>
              )}
            </span>
            {c.label[lang]}
          </button>
        );
      })}
    </div>
  );
}

function polar(f: number, r = 80) {
  const a = ((f * 240 - 120) * Math.PI) / 180;
  return [108 + r * Math.sin(a), 108 - r * Math.cos(a)];
}
const curve = 'M' + polar(0).join(' ') + 'A80 80 0 1 1 ' + polar(1).join(' ');

// The hit area is an HTML layer. Some browsers ignore touch-action on SVG strokes.
const band = (radius: number) =>
  Array.from({ length: 61 }, (_, i) => {
    const [x, y] = polar(i / 60, radius);
    return (x / 216) * 100 + '% ' + (y / 172) * 100 + '%';
  });
const hitArea =
  'polygon(' + [...band(108), ...band(50).reverse()].join(',') + ')';

function ScaleControl({ name, value, update }: Input & { name: Scale }) {
  const { t, price, length } = useCopy();
  const radius = name === 'radiusMeters';
  const { min, max, step } = limits[name];
  const n = value[name];
  const label = radius ? t.radius : t.bill;
  const display =
    n === null ? t.limit : radius ? length(n) : t.cap + ' ' + price(n);
  const fraction = ((n ?? min) - min) / (max - min);
  const adjust = (next: number | null) =>
    update({
      [name]: next === null ? null : Math.max(min, Math.min(max, next)),
    });
  const delta = (sign: number) =>
    adjust(n === null ? (sign === 1 ? min : max) : n + step * sign);
  const drag = useRef<{
    id: number;
    before: number | null;
    last: number;
    target: Element;
  } | null>(null);
  const control = useRef<HTMLDivElement>(null);
  function sample(e: PointerEvent, initial: boolean) {
    const rect = control.current!.getBoundingClientRect();
    if (!radius)
      return Math.max(
        0,
        Math.min(1, (e.clientX - rect.left - 14) / (rect.width - 28)),
      );
    const dx = ((e.clientX - rect.left) * 216) / rect.width - 108;
    const dy = ((e.clientY - rect.top) * 216) / rect.width - 108;
    const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (Math.hypot(dx, dy) < 36) return null;
    if (Math.abs(angle) > 120.5) {
      if (initial) return null;
      return drag.current!.last < 0.5 ? 0 : 1;
    }
    return Math.min(1, Math.max(0, (angle + 120) / 240));
  }
  function track(e: PointerEvent, initial = false) {
    if (initial) {
      if (!e.isPrimary || e.button !== 0 || drag.current) return;
    } else if (drag.current?.id !== e.pointerId) return;
    const f = sample(e, initial);
    if (f === null) return;
    if (initial) {
      e.preventDefault();
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      control.current
        ?.querySelector<HTMLElement>('[role=slider],input')
        ?.focus({ preventScroll: true });
      drag.current = { id: e.pointerId, before: n, last: f, target };
    }
    drag.current!.last = f;
    adjust(min + Math.round(f * ((max - min) / step)) * step);
  }
  function end(rollback: boolean, id?: number) {
    const active = drag.current;
    if (!active || (id !== undefined && active.id !== id)) return;
    drag.current = null;
    if (rollback) adjust(active.before);
    if (active.target.hasPointerCapture(active.id))
      active.target.releasePointerCapture(active.id);
  }
  const pointer = {
    onPointerDown: (e: PointerEvent) => track(e, true),
    onPointerMove: (e: PointerEvent) => track(e),
    onPointerUp: (e: PointerEvent) => end(false, e.pointerId),
    onPointerCancel: (e: PointerEvent) => end(true, e.pointerId),
    onLostPointerCapture: (e: PointerEvent) => end(true, e.pointerId),
  };
  function key(e: KeyboardEvent) {
    switch (e.key) {
      case 'Escape':
        if (!drag.current) return;
        end(true);
        e.stopPropagation();
        break;
      case 'ArrowUp':
      case 'ArrowRight':
        delta(1);
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        delta(-1);
        break;
      case 'Home':
        adjust(min);
        break;
      case 'End':
        adjust(max);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  const button = (direction: 1 | -1) => (
    <button
      className="step"
      aria-label={(direction === 1 ? t.more : t.less) + ' · ' + label}
      onClick={() => delta(direction)}
      disabled={n === (direction === 1 ? max : min)}
    >
      <Icon name={direction === 1 ? 'plus' : 'minus'} />
    </button>
  );
  const [x, y] = polar(fraction);
  return (
    <div
      className={
        'scale ' +
        (radius ? 'distance' : 'budget') +
        (n === null ? ' unlimited' : '')
      }
    >
      <div className="labelrow">
        <h2>{label}</h2>
        {!radius && <div className="amount">{display}</div>}
        {n !== null && (
          <button
            className="remove"
            title={t.remove}
            aria-label={t.remove + ' · ' + label}
            onClick={() => adjust(null)}
          >
            <Icon name="reset" size={16} />
          </button>
        )}
      </div>
      <p className="hint">{radius ? t.straight : t.per}</p>
      <div className="control">
        {button(-1)}
        {radius ? (
          <div ref={control} className="dial">
            <div
              tabIndex={0}
              role="slider"
              aria-label={label}
              aria-valuetext={display}
              aria-valuemin={min}
              aria-valuemax={max}
              aria-valuenow={n ?? min}
              onKeyDown={key}
            >
              <svg viewBox="0 0 216 172" aria-hidden="true">
                <g fill="none" strokeLinecap="round">
                  <path d={curve} stroke="var(--track)" strokeWidth="8" />
                  <path
                    d={curve}
                    pathLength="1"
                    stroke="var(--blue)"
                    strokeWidth="8"
                    strokeDasharray={fraction + ' 1'}
                    opacity={fraction ? 1 : 0}
                  />
                  {Array.from({ length: 19 }, (_, i) => {
                    const [a, b] = polar(i / 18, 65),
                      [c, d] = polar(i / 18, i % 3 === 0 ? 58 : 62);
                    return (
                      <line
                        key={i}
                        x1={a}
                        y1={b}
                        x2={c}
                        y2={d}
                        strokeWidth="2"
                        stroke={
                          i / 18 <= fraction && n !== null
                            ? 'var(--blue)'
                            : '#a6b0c4'
                        }
                      />
                    );
                  })}
                  <circle
                    cx={x}
                    cy={y}
                    r="12"
                    fill="white"
                    stroke={n === null ? 'var(--quiet)' : 'var(--blue)'}
                    strokeWidth="5"
                  />
                </g>
              </svg>
              <div
                aria-hidden="true"
                className="arc-hit"
                style={{ clipPath: hitArea }}
                {...pointer}
              />
            </div>
            <span className="amount">{display}</span>
          </div>
        ) : (
          <div className="line" ref={control}>
            <span className="track">
              <span style={{ width: fraction * 100 + '%' }} />
              <i style={{ left: fraction * 100 + '%' }} />
            </span>
            <input
              type="range"
              aria-label={label}
              aria-valuetext={display}
              min={min}
              max={max}
              step={step}
              value={n ?? min}
              onKeyDown={key}
              onChange={(e) => {
                if (!drag.current) adjust(e.target.valueAsNumber);
              }}
              {...pointer}
            />
            <span className="ends">
              <span>50</span>
              <span>1 000</span>
            </span>
          </div>
        )}
        {button(1)}
      </div>
      {!radius && <p className="exclusion">{n !== null ? t.unknown : null}</p>}
    </div>
  );
}

export function Controls({ point, ...props }: Input & { point: () => void }) {
  const { t } = useCopy();
  return (
    <>
      <ScaleControl name="averageBillMaxMinor" {...props} />
      <ScaleControl name="radiusMeters" {...props} />
      <button onClick={point} className="point" data-return="point">
        <Icon name={props.value.origin ? 'check' : 'target'} size={19} />
        {props.value.origin ? t.origin : t.choose}
      </button>
    </>
  );
}
