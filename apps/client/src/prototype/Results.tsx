import type { PlaceSummary, Point } from '@underlocal/contracts/fynway';
import { useCopy, LocalText } from './locale';
import { Food, Icon } from './art';

export function PlaceName({
  place,
  long = false,
}: {
  place: PlaceSummary;
  long?: boolean;
}) {
  const { t } = useCopy();
  return (
    <>
      <LocalText value={place.name} />
      {long ? ' · ' + t.longTitle : ''}
    </>
  );
}
export function Facts({ place: p }: { place: PlaceSummary }) {
  const { t, price, length } = useCopy();
  return (
    <div className="facts">
      <strong>
        {p.averageBillMinor === null
          ? t.unknownBill
          : price(p.averageBillMinor)}
      </strong>
      {p.distanceMeters !== null && (
        <span>
          {length(p.distanceMeters)} {t.distance}
        </span>
      )}
      <span>
        {p.menuKind === 'none'
          ? t.noMenu
          : p.menuKind === 'photo'
            ? t.image
            : t.menu}
      </span>
      {p.temporaryClosed && <b className="warn">{t.temporary}</b>}
    </div>
  );
}
export function Rows({
  places,
  select,
  long,
  category,
}: {
  places: PlaceSummary[];
  select: (p: PlaceSummary) => void;
  long: boolean;
  category?: string | null;
}) {
  return (
    <div className="rows">
      {places.map((p) => (
        <button key={p.id} data-place={p.id} onClick={() => select(p)}>
          <Food kind={category ?? p.categoryKeys[0]} />
          <div>
            <strong>
              <PlaceName place={p} long={long} />
            </strong>
            <p>
              <LocalText value={p.address} />
            </p>
            <Facts place={p} />
          </div>
          <Icon name="right" size={18} />
        </button>
      ))}
    </div>
  );
}

export function Streets() {
  return (
    <svg
      className="streets"
      viewBox="0 0 820 780"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="blocks"
          width="178"
          height="146"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-18)"
        >
          <rect width="178" height="146" fill="#f3f1e9" />
          <path
            d="M5 5h168v136H5Z M7 88h166M70 7v80"
            fill="none"
            stroke="white"
            strokeWidth="8"
          />
          <path
            d="M20 21h18v34h16v17H20ZM92 23h65v14H92ZM125 41h32v25h-32ZM26 107h63v18H26ZM119 111h36v14h-36Z"
            fill="#e1e2dd"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#blocks)" />
      <path
        d="M0 50Q260 178 285 267L220 389 0 445ZM605 612 810 520 820 700 685 746Z"
        fill="#cbe6c4"
      />
      <path
        d="M-30 765Q34 551 214 547T520 261T875 165"
        fill="none"
        stroke="#addbf4"
        strokeWidth="52"
      />
      <g strokeLinecap="round" fill="none">
        {[32, 26].map((w) => (
          <path
            key={w}
            stroke={w === 32 ? '#deded6' : 'white'}
            strokeWidth={w}
            d="M-10 181 375 470Q435 515 539 550L850 664M253 -20 447 483 538 815M-20 622 850 339M634 -15 528 196 309 360 38 811"
          />
        ))}
        <path
          d="M-10 181 375 470Q435 515 539 550L850 664M253 -20 447 483 538 815"
          stroke="#f8d99a"
          strokeWidth="5"
        />
      </g>
    </svg>
  );
}

type MapProps = {
  places: PlaceSummary[];
  origin: Point | null;
  category: string | null;
  choose: (group: PlaceSummary[]) => void;
};
export function Scheme({ places, origin, category, choose }: MapProps) {
  const { t, lang } = useCopy();
  const pins = new Map<string, PlaceSummary[]>();
  for (const p of places) {
    const key = p.point.lat + ',' + p.point.lng;
    pins.set(key, [...(pins.get(key) ?? []), p]);
  }
  return (
    <div className="scheme" aria-label={t.sim} role="region">
      <Streets />
      <span className="sim">{t.sim}</span>
      <div className="pinfield">
        {Array.from(pins.entries()).map(([key, group]) => {
          const [p] = group;
          // Deliberately offset stops on the synthetic diagram so all targets remain reachable.
          const offset = p.point.lat - 50.25;
          const x =
            pins.size === 1
              ? 53
              : offset < 0.002
                ? 49
                : offset < 0.005
                  ? 23
                  : offset < 0.01
                    ? 76
                    : 38;
          const y =
            pins.size === 1
              ? 47
              : offset < 0.002
                ? 79
                : offset < 0.005
                  ? 55
                  : offset < 0.01
                    ? 39
                    : 14;
          return (
            <button
              key={key}
              className="pin"
              style={{ left: x + '%', top: y + '%' }}
              onClick={() => choose(group)}
              data-places={group.map((p) => p.id).join(' ')}
              aria-label={group
                .map(
                  (p) =>
                    (lang !== p.name.lang && p.name.translation) ||
                    p.name.original,
                )
                .join(' · ')}
            >
              <Food kind={category ?? p.categoryKeys[0]} />
              {group.length > 1 && <strong>{group.length}</strong>}
              {origin && offset === 0 && (
                <span className="dot" aria-label={t.origin} />
              )}
            </button>
          );
        })}
      </div>
      {origin && (
        <span className="legend">
          <i />
          {t.origin}
        </span>
      )}
    </div>
  );
}
