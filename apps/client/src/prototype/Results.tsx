import { localVenue } from '@underlocal/contracts/fynway';
import { reviewsEnabled } from '../reviewsEnabled';
import { Star } from 'lucide-react';
import { RouteLink } from './RouteLink';
import { placeDirections } from '../trails';
import { offers } from './searchChoices';
import type { Filters } from './Controls';
import { options, groups, type Feature } from '@underlocal/contracts/fynway';
import { memo, useRef, useEffect, useState, type KeyboardEvent } from 'react';
import {
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  ChevronDown,
  MapPin,
  Navigation,
  Utensils,
} from 'lucide-react';
import type { PlaceSummary } from '@underlocal/contracts/fynway';

import { story, type Order, type Sort } from './guide';
import { useCopy } from './locale';
import { HeartButton } from './Saved';
import { Brand } from '../Brand';
import { Photo, CopyAddress } from './art';

type Listing = {
  places: PlaceSummary[];
  long: boolean;
  select: (p: PlaceSummary) => void;
  highlight?: (id: string) => void;
  active?: string;
};
type Sorting = { order: Order; sort: (field: Sort) => void };

export function Status({ p }: { p: PlaceSummary }) {
  const { t } = useCopy();

  return (
    <span className={'status ' + (p.temporaryClosed ? 'closed' : '')}>
      {p.temporaryClosed
        ? t.temporary
        : p.checks.hoursAt
          ? t.charts
          : t.hourShort}
    </span>
  );
}
function Matched({ p, amount = false }: { p: PlaceSummary; amount?: boolean }) {
  const { price, lang, t } = useCopy();
  const matches = p.matchedDishes;
  if (!matches?.length) return null;
  const first = matches[0];
  const { name } = first;
  return amount ? (
    <span className="bill">
      {first.priceMinor === null ? t.noPrice : price(first.priceMinor)}
      {matches.length > 1
        ? (lang === 'uk' ? ' · ще ' : ' · +') + (matches.length - 1)
        : ''}
    </span>
  ) : (
    <span className="dish-name">
      {name.lang === lang ? name.original : (name.translation ?? name.original)}
    </span>
  );
}
function Rating({ p }: { p: PlaceSummary }) {
  const { lang } = useCopy();
  const stats = p.rating;
  if (!stats?.count || stats.average == null) return null;
  const score = stats.average.toLocaleString(lang, {
    minimumFractionDigits: 1,
  });
  return (
    <span
      className="place-score"
      aria-label={
        score +
        ' / 5 · ' +
        stats.count +
        (lang === 'uk' ? ' відгуків' : ' reviews')
      }
    >
      <Star aria-hidden size={13} fill="currentColor" />
      {score} ({stats.count})
    </span>
  );
}
export function Bill({ p }: { p: PlaceSummary }) {
  const { price, t, lang } = useCopy();
  const listing = localVenue(p.id);
  if (listing && p.averageBillMinor === null)
    return (
      <span className="bill">
        {listing.items.length
          ? (lang === 'uk' ? 'Страви від ' : 'Items from ') +
            price(Math.min(...listing.items.map((i) => i[1])) * 100)
          : lang === 'uk'
            ? 'Чек невідомий'
            : 'Bill unknown'}
      </span>
    );
  return (
    <span className="bill">
      {p.averageBillMinor === null ? t.unknownBill : price(p.averageBillMinor)}
    </span>
  );
}
export function Title({ p, long }: { p: PlaceSummary; long: boolean }) {
  const { t, lang } = useCopy();
  return (
    <>
      {story(p, lang).title}
      {long ? ' — ' + t.longTitle : ''}
    </>
  );
}
function move(e: KeyboardEvent<HTMLElement>) {
  const all = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-place]'),
  );
  const pos = all.indexOf(document.activeElement as HTMLButtonElement);
  if (pos < 0) return;
  const dest = (
    {
      ArrowDown: Math.min(pos + 1, all.length - 1),
      ArrowUp: Math.max(0, pos - 1),
      Home: 0,
      End: all.length - 1,
    } as Record<string, number>
  )[e.key];
  if (dest === undefined) return;
  e.preventDefault();
  all[dest].focus();
}

type Entry = Pick<Listing, 'select' | 'highlight'> & {
  p: PlaceSummary;
  active: boolean;
};

// Pass a boolean per item so focus changes update only the two affected cards.
const Row = memo(function Row({
  p,
  i,
  active,
  select,
  highlight,
  long,
}: Entry & { i: number; long: boolean }) {
  const { length, lang } = useCopy();
  const s = story(p, lang);
  return (
    <li style={{ animationDelay: Math.min(i, 7) * 38 + 'ms' }}>
      <button
        data-place={p.id}
        aria-current={active || undefined}
        className="row"
        onClick={() => select(p)}
        onMouseEnter={() => highlight?.(p.id)}
        onMouseLeave={() => highlight?.('')}
        onFocus={() => highlight?.(p.id)}
        onBlur={() => highlight?.('')}
      >
        <Photo tile={s.tile} fallback={s.fallback} media={p.cover} />
        <span className="info">
          <span className="genre">
            <Rating p={p} />
            {lang === 'uk' ? s.genre : s.en}
          </span>
          <strong>
            <Title p={p} long={long} />
          </strong>
          {p.matchedDishes ? (
            <Matched p={p} />
          ) : (
            <span className="address">
              <MapPin />
              {s.address}
            </span>
          )}
          <span className="meta">
            {p.matchedDishes ? <Matched p={p} amount /> : <Bill p={p} />}
            {p.distanceMeters !== null && (
              <span>{length(p.distanceMeters)}</span>
            )}
          </span>
          {p.temporaryClosed && <Status p={p} />}
        </span>
        <ChevronRight className="chev" />
      </button>
      <HeartButton id={p.id} name={s.title} />
    </li>
  );
});

export function Rows({ places, select, highlight, active, long }: Listing) {
  return (
    <ul className="rows" onKeyDown={move}>
      {places.map((p, i) => (
        <Row
          key={p.id}
          p={p}
          i={i}
          active={active === p.id}
          select={select}
          highlight={highlight}
          long={long}
        />
      ))}
    </ul>
  );
}

export function SortingMenu({
  order,
  sort,
  origin,
}: { origin: boolean } & Sorting) {
  const { t } = useCopy();
  const [open, toggle] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!holder.current?.contains(e.target as Node)) toggle(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  const options: Sort[] = ['standard', 'byName', 'byBill'];
  if (origin) options.push('byRange');
  if (reviewsEnabled) options.push('byRating', 'byPopularity');
  return (
    <div
      className="sorting"
      ref={holder}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          toggle(false);
          trigger.current?.focus();
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (!open) {
            toggle(true);
            return;
          }
          const opts = Array.from(
            holder.current!.querySelectorAll<HTMLButtonElement>(
              '.popover button',
            ),
          );
          const i = opts.indexOf(document.activeElement as HTMLButtonElement);
          opts[
            (i +
              (e.key === 'ArrowDown' ? 1 : i === -1 ? 0 : -1) +
              opts.length) %
              opts.length
          ]?.focus();
        }
      }}
    >
      <button
        className="sort"
        ref={trigger}
        aria-expanded={open}
        aria-label={t.sort + ' · ' + t[order.field]}
        onClick={() => toggle(!open)}
      >
        {order.field === 'standard' ? (
          <ArrowUpDown />
        ) : order.descending ? (
          <ArrowDown />
        ) : (
          <ArrowUp />
        )}
        {t[order.field]}
        <ChevronDown />
      </button>
      {open && (
        <div className="popover">
          {options.map((field) => (
            <button
              key={field}
              aria-pressed={field === order.field}
              onClick={() => {
                sort(field);
                toggle(false);
                trigger.current?.focus();
              }}
            >
              {t[field]}{' '}
              {field === order.field &&
                (field === 'standard' ? (
                  <Check />
                ) : order.descending ? (
                  <ArrowDown />
                ) : (
                  <ArrowUp />
                ))}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Table({
  criteria,
  places,
  select,
  long,
  active,
  order,
  sort,
  point,
  origin,
  mobile,
}: Listing &
  Sorting & {
    criteria: Filters;
    point: () => void;
    origin: boolean;
    mobile: boolean;
  }) {
  const { t, length, lang } = useCopy();
  const [attribute, selectAttribute] = useState<Feature | 'distance'>(
    origin ? 'distance' : 'wifi',
  );
  const highest = Math.max(1, ...places.map((p) => p.averageBillMinor ?? 0));
  useEffect(() => selectAttribute(origin ? 'distance' : 'wifi'), [origin]);
  const distance = attribute === 'distance' && origin;
  const featureName = options.find((o) => o.key === attribute)?.[lang];
  const label = lang === 'uk' ? 'Ознака' : 'Feature';
  function head(field: Sort, title: string) {
    const selected = order.field === field;
    const Icon = selected
      ? order.descending
        ? ArrowDown
        : ArrowUp
      : ArrowUpDown;
    return (
      <th
        scope="col"
        aria-sort={
          selected ? (order.descending ? 'descending' : 'ascending') : 'none'
        }
      >
        <button onClick={() => sort(field)}>
          {title}
          <Icon />
        </button>
      </th>
    );
  }
  return (
    <>
      <div className="comparison-options">
        <label>
          {label}
          <span>
            {attribute === 'distance' ? t.radius : featureName}
            <ChevronDown />
          </span>
          <select
            aria-label={label}
            value={attribute}
            onChange={(e) => {
              const v = e.target.value as Feature | 'distance';
              if (v === 'distance' && !origin) {
                point();
                return;
              }
              selectAttribute(v);
            }}
          >
            <option value="distance">{t.radius}</option>
            {groups.map((g) => (
              <optgroup key={g.id} label={g[lang]}>
                {g.options.map((o) => (
                  <option value={o.key} key={o.key}>
                    {o[lang]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {!origin && (
          <button aria-label={t.choose} title={t.choose} onClick={point}>
            <Navigation />
            {t.radius}
          </button>
        )}
      </div>
      <table onKeyDown={move}>
        <thead>
          <tr>
            {head('byName', t.place)}
            {!mobile && (
              <>
                <th scope="col">{t.address}</th>
                <th scope="col">{t.status}</th>
              </>
            )}
            {head('byBill', mobile ? t.billShort : t.bill)}
            {distance ? (
              head('byRange', mobile ? t.km : t.radius)
            ) : (
              <th
                scope="col"
                className="feature-heading"
                aria-label={featureName}
                title={featureName}
              >
                {mobile && featureName && featureName.length > 7
                  ? lang === 'uk'
                    ? 'Збіг'
                    : 'Match'
                  : featureName}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {places.map((p, i) => {
            const s = story(p, lang);
            return (
              <tr
                key={p.id}
                style={{ animationDelay: i * 38 + 'ms' }}
                onClick={(e) => {
                  if (
                    !(e.target as HTMLElement).closest('button') &&
                    !window.getSelection()?.toString()
                  )
                    select(p);
                }}
                aria-current={active === p.id || undefined}
              >
                <td>
                  <button data-place={p.id} onClick={() => select(p)}>
                    <Photo
                      tile={s.tile}
                      fallback={s.fallback}
                      media={p.cover}
                    />
                    <span>
                      <strong>
                        <Title p={p} long={long} />
                      </strong>
                      {mobile ? (
                        p.temporaryClosed ? (
                          <Status p={p} />
                        ) : null
                      ) : (
                        <small>
                          <Utensils />
                          {lang === 'uk' ? s.genre : s.en}
                        </small>
                      )}
                    </span>
                  </button>
                  {mobile && (
                    <div className="compare-controls">
                      <CopyAddress address={s.address} />
                      <HeartButton id={p.id} name={s.title} />
                    </div>
                  )}
                  {!mobile && <HeartButton id={p.id} name={s.title} />}
                </td>
                {!mobile && (
                  <>
                    <td>
                      <div>
                        {s.address}
                        <CopyAddress address={s.address} />
                      </div>
                    </td>
                    <td>
                      <Status p={p} />
                    </td>
                  </>
                )}
                <td>
                  {mobile && p.averageBillMinor === null ? (
                    <span aria-label={t.unknownBill}>—</span>
                  ) : (
                    <Bill p={p} />
                  )}
                  {p.averageBillMinor !== null && (
                    <span className="price-bar">
                      <i
                        style={{
                          transform:
                            'scaleX(' + p.averageBillMinor / highest + ')',
                        }}
                      />
                    </span>
                  )}
                </td>
                <td>
                  {distance ? (
                    p.distanceMeters === null ? (
                      '—'
                    ) : (
                      length(p.distanceMeters)
                    )
                  ) : attribute !== 'distance' &&
                    offers(p, criteria, attribute) ? (
                    <Check
                      className="confirmed"
                      aria-label={lang === 'uk' ? 'Є' : 'Available'}
                    />
                  ) : (
                    <span
                      aria-label={lang === 'uk' ? 'Немає даних' : 'Unconfirmed'}
                    >
                      —
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!distance && (
        <p className="compare-note">
          {lang === 'uk'
            ? 'Галочка — є в описі або меню. Риска — даних немає.'
            : 'A check means listed, a dash means unconfirmed.'}
        </p>
      )}
    </>
  );
}
export function Loading() {
  return (
    <div className="skeleton" aria-hidden="true">
      <header>
        <Brand />
        <span className="load-bar" />
      </header>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ animationDelay: i * 80 + 'ms' }}>
          <i />
          <span>
            <i />
            <i />
            <i />
          </span>
        </div>
      ))}
    </div>
  );
}

type ReelActions = {
  expand: (p: PlaceSummary) => void;
  mode: 'demo' | 'live';
};
const ReelTile = memo(function ReelTile({
  p,
  active,
  select,
  highlight,
  expand,
  mode,
}: Entry & ReelActions) {
  const { lang, t, length } = useCopy();
  const url = placeDirections(p.point, mode);
  const gesture = useRef<{ pointer: number; x: number; y: number } | null>(
    null,
  );
  const moved = useRef(false);

  const info = story(p, lang);
  return (
    <div className="reel-tile" aria-current={active || undefined}>
      <button
        className="reel-open"
        title={t.swipe}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          gesture.current = {
            pointer: e.pointerId,
            x: e.clientX,
            y: e.clientY,
          };
          moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || e.pointerId !== g.pointer) return;
          const dy = Math.max(0, g.y - e.clientY);
          if (dy > 8) moved.current = true;
          if (
            dy > Math.abs(g.x - e.clientX) &&
            !matchMedia('(prefers-reduced-motion:reduce)').matches
          )
            e.currentTarget.parentElement!.style.transform =
              'translateY(-' + Math.min(24, dy * 0.35) + 'px)';
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g || g.pointer !== e.pointerId) return;
          const dy = g.y - e.clientY;
          if (dy >= 42 && dy > Math.abs(g.x - e.clientX)) {
            moved.current = true;
            expand(p);
          }
        }}
        onLostPointerCapture={(e) => {
          gesture.current = null;
          e.currentTarget.parentElement!.style.removeProperty('transform');
        }}
        onClick={(e) => {
          if (!moved.current || !e.detail) select(p);
          moved.current = false;
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) highlight?.(p.id);
        }}
      >
        <Photo tile={info.tile} fallback={info.fallback} media={p.cover} />
        <span className="reel-text">
          <span className="reel-title">
            <strong>{info.title}</strong>
            <Rating p={p} />
          </span>
          {p.matchedDishes ? (
            <Matched p={p} />
          ) : (
            <span>
              {p.counter && (lang === 'uk' ? 'АЗС · ' : 'Petrol station · ')}
              {info.address}
            </span>
          )}
          <span className="reel-price">
            {p.matchedDishes ? <Matched p={p} amount /> : <Bill p={p} />}
            {p.distanceMeters !== null && (
              <small>{length(p.distanceMeters)}</small>
            )}
          </span>
        </span>
      </button>
      <HeartButton id={p.id} name={info.title} />
      {url && (
        <RouteLink id={p.id} name={info.title} mode={mode} url={url} compact />
      )}
    </div>
  );
});

export function Reel({
  places,
  current,
  active,
  select,
  highlight,
  expand,
  mode,
}: Listing &
  ReelActions & {
    current: string;
  }) {
  const { t } = useCopy();
  const strip = useRef<HTMLDivElement>(null);
  const lastScroll = useRef('');
  const settle = useRef<number | undefined>(undefined);
  useEffect(() => {
    const el = strip.current;
    const i = places.findIndex((p) => p.id === current);
    const first = el?.firstElementChild as HTMLElement | null;
    if (el && first && current !== lastScroll.current) {
      const card = el.children[Math.max(0, i)] as HTMLElement;
      el.scrollLeft = card.offsetLeft - first.offsetLeft;
    }
    lastScroll.current = i < 0 ? '' : current;
    return () => window.clearTimeout(settle.current);
  }, [current, places]);
  return (
    <div
      ref={strip}
      className="reel"
      aria-label={t.list}
      role="group"
      onScroll={(e) => {
        const el = e.currentTarget;
        // Wait for the swipe to settle. Flying to every intermediate tile
        // makes the map race the scroll and downloads many unnecessary tiles.
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(() => {
          const first = el.children[0] as HTMLElement | undefined;
          const second = el.children[1] as HTMLElement | undefined;
          if (!first || !second) return;
          const stride = second.offsetLeft - first.offsetLeft;
          if (stride <= 0) return;
          const index = Math.max(
            0,
            Math.min(places.length - 1, Math.round(el.scrollLeft / stride)),
          );
          if (!current && index === 0) return;
          const id = places[index]?.id;
          if (id && id !== current) {
            lastScroll.current = id;
            highlight?.(id);
          }
        }, 90);
      }}
    >
      {places.map((p) => (
        <ReelTile
          key={p.id}
          p={p}
          active={active === p.id}
          select={select}
          highlight={highlight}
          expand={expand}
          mode={mode}
        />
      ))}
    </div>
  );
}
