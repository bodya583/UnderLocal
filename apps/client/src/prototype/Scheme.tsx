import { useState, useRef, type PointerEvent } from 'react';
import {
  Coffee,
  Utensils,
  CakeSlice,
  Croissant,
  Plus,
  Minus,
  LocateFixed,
  Maximize,
  Layers2,
  MapPin,
} from 'lucide-react';
import type { PlaceSummary } from '@underlocal/contracts/fynway';
import { Tool } from './art';
import { Cartography } from './Cartography';
import { story } from './guide';
import { useCopy } from './locale';

type View = { x: number; y: number; zoom: number };
const initial = { x: 0, y: 0, zoom: 1 };
function clamp(view: View) {
  const edge = 75 * view.zoom - 50;
  const bound = (v: number) => Math.min(edge, Math.max(-edge, v));
  return { ...view, x: bound(view.x), y: bound(view.y) };
}

export function Scheme({
  places,
  choose,
  active,
  highlight,
  origin,
  point,
}: {
  places: PlaceSummary[];
  choose: (places: PlaceSummary[]) => void;
  active?: string;
  highlight: (id: string) => void;
  origin: boolean;
  point: () => void;
}) {
  const { t, price, count } = useCopy();
  const [view, set] = useState(initial);
  const [moving, move] = useState(false);
  const drag = useRef<{ x: number; y: number; view: View; id: number } | null>(
    null,
  );
  function zoom(factor: number) {
    const next = Math.max(1, Math.min(2.5, view.zoom + factor));
    set(
      clamp({
        zoom: next,
        x: (view.x * next) / view.zoom,
        y: (view.y * next) / view.zoom,
      }),
    );
  }
  function pan(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    set(
      clamp({
        ...start.view,
        x:
          start.view.x +
          ((e.clientX - start.x) * 100) / e.currentTarget.clientWidth,
        y:
          start.view.y +
          ((e.clientY - start.y) * 100) / e.currentTarget.clientHeight,
      }),
    );
  }
  const groups: Record<string, PlaceSummary[]> = {};
  for (const p of places) {
    const key = p.point.lat + ',' + p.point.lng;
    (groups[key] ??= []).push(p);
  }
  return (
    <section aria-label={t.sim} className={'map' + (moving ? ' moving' : '')}>
      <div
        className="pan"
        tabIndex={0}
        aria-label={t.map}
        role="region"
        onPointerDown={(e) => {
          if (
            e.button !== 0 ||
            !e.isPrimary ||
            (e.target as Element).closest('button')
          )
            return;
          drag.current = { x: e.clientX, y: e.clientY, view, id: e.pointerId };
          e.currentTarget.setPointerCapture(e.pointerId);
          move(true);
        }}
        onPointerMove={pan}
        onLostPointerCapture={(e) => {
          if (e.pointerId === drag.current?.id) {
            drag.current = null;
            move(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === '+' || e.key === '=') zoom(0.5);
          else if (e.key === '-') zoom(-0.5);
          else if (e.key === 'Home') set(initial);
          else if (e.key.startsWith('Arrow')) {
            const dx =
              e.key === 'ArrowLeft' ? 6 : e.key === 'ArrowRight' ? -6 : 0;
            const dy = e.key === 'ArrowUp' ? 6 : e.key === 'ArrowDown' ? -6 : 0;
            set(clamp({ ...view, x: view.x + dx, y: view.y + dy }));
          } else return;
          e.preventDefault();
        }}
      >
        <div
          className="world"
          style={{
            transform:
              'translate(' +
              view.x +
              '%,' +
              view.y +
              '%) scale(' +
              view.zoom +
              ')',
          }}
        >
          <Cartography />
          {Object.values(groups).map((group, i) => {
            const p = group[0],
              s = story(p),
              multiple = group.length > 1;
            const Icon = multiple
              ? Layers2
              : [Utensils, Coffee, CakeSlice, Utensils, Croissant][s.tile ?? 0];
            const hot = group.some((row) => row.id === active);
            const text = multiple
              ? count(group.length)
              : p.averageBillMinor === null
                ? s.title
                : price(p.averageBillMinor);
            return (
              <div
                key={p.point.lat + ',' + p.point.lng}
                className={
                  'marker' +
                  (hot ? ' hot' : '') +
                  (s.y > 65 ? ' south' : '') +
                  (origin && p.distanceMeters === 0 ? ' at-origin' : '')
                }
                style={{
                  left: s.x + '%',
                  top: s.y + '%',
                  transform: 'scale(' + 1 / view.zoom + ')',
                }}
              >
                <button
                  data-places={group.map((row) => row.id).join(',')}
                  style={{ animationDelay: i * 42 + 'ms' }}
                  aria-label={
                    multiple ? t.overlap + ' · ' + text : s.title + ' · ' + text
                  }
                  onClick={() => choose(group)}
                  onMouseEnter={() => highlight(p.id)}
                  onMouseLeave={() => highlight('')}
                  onFocus={() => highlight(p.id)}
                  onBlur={() => highlight('')}
                >
                  <span>
                    <Icon />
                    {text}
                  </span>
                </button>
                {!multiple && p.averageBillMinor !== null && <b>{s.title}</b>}
              </div>
            );
          })}
          {origin && (
            <span
              className="origin-dot"
              aria-label={t.origin}
              role="img"
              style={{
                transform: 'translate(-50%, 2px) scale(' + 1 / view.zoom + ')',
              }}
            />
          )}
        </div>
      </div>
      <button
        className={'map-point' + (origin ? ' is-set' : '')}
        aria-label={origin ? t.origin : t.location}
        onClick={point}
      >
        <LocateFixed />
        <span>{origin ? t.origin : t.location}</span>
        {origin && <span className="origin-short">{t.shortOrigin}</span>}
      </button>
      <div className="zoom">
        <Tool
          label={t.zoomIn}
          disabled={view.zoom >= 2.5}
          onClick={() => zoom(0.5)}
        >
          <Plus />
        </Tool>
        <Tool
          label={t.zoomOut}
          disabled={view.zoom === 1}
          onClick={() => zoom(-0.5)}
        >
          <Minus />
        </Tool>
        <Tool label={t.center} onClick={() => set(initial)}>
          <Maximize />
        </Tool>
      </div>
      <span className="credit">
        <MapPin />
        {t.sim}
      </span>
    </section>
  );
}
