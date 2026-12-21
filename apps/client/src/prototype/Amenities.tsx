import { useState, useEffect } from 'react';
import {
  ChevronDown,
  SlidersHorizontal,
  DoorOpen,
  Wallet,
  Store,
  PlugZap,
  X,
} from 'lucide-react';
import {
  amenityCoverage,
  amenityKeys,
  amenityValue,
  canFilterAmenity,
  type Amenity,
  type AmenityFacts,
  type AmenityCoverage,
  type AmenityState,
  type AmenitySelection,
} from '@underlocal/contracts/fynway';
import { amenityLabels, amenityGroups } from '../amenityLabels';
import { useCopy } from './locale';
import { read } from './catalogue';
import './amenities.css';
import { multiCity, selectedCity } from '../city';

type Props = {
  value?: AmenitySelection;
  update: (changes: { amenities?: AmenitySelection }) => void;
};
const icons = { pay: Wallet, access: DoorOpen, hall: Store, energy: PlugZap };
function toggle(
  value: AmenitySelection | undefined,
  k: Amenity,
  v: AmenityState,
) {
  const next = { ...value };
  if (value?.[k] === v) delete next[k];
  else next[k] = v;
  return { amenities: Object.keys(next).length ? next : undefined };
}
export function AmenityTags({ value, update }: Props) {
  const { lang, t } = useCopy(),
    l = amenityLabels[lang];
  return (
    <>
      {amenityKeys.map((k) => {
        const v = value?.[k];
        if (!v) return null;
        const label = l.names[k] + ' · ' + l.states[v];
        return (
          <button
            key={k}
            className="tag-include"
            aria-label={t.remove + ' · ' + label}
            onClick={() => update(toggle(value, k, v))}
          >
            {label}
            <X />
          </button>
        );
      })}
    </>
  );
}
function Help({ group }: { group: string }) {
  const { lang } = useCopy();
  if (group !== 'access' && group !== 'energy') return null;
  return <p className="amenity-help">{amenityLabels[lang][group]}</p>;
}
function GroupTitle({ group }: { group: (typeof amenityGroups)[number] }) {
  const { lang } = useCopy(),
    Icon = icons[group.key];
  return (
    <h4 className="amenity-heading">
      <Icon aria-hidden="true" />
      {group[lang]}
    </h4>
  );
}
export function AmenityFilters({
  value,
  update,
  visible,
  searching,
}: Props & { visible: Amenity[]; searching: boolean }) {
  const { lang, t } = useCopy(),
    l = amenityLabels[lang];
  const [open, expand] = useState(false),
    [stats, setStats] = useState<AmenityCoverage | null>(),
    [attempt, retry] = useState(0);
  const count = Object.keys(value ?? {}).length;
  useEffect(() => {
    if (!open && !searching) return;
    const controller = new AbortController();
    void read(
      multiCity ? 'amenities?cityId=' + selectedCity.id : 'amenities',
      amenityCoverage,
      controller.signal,
    )
      .then((v) => {
        if (!controller.signal.aborted) setStats(v);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStats(null);
      });
    return () => controller.abort();
  }, [open, searching, attempt]);
  return (
    <details
      className="range-fold amenity-fold"
      open={searching || open}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        <SlidersHorizontal />
        <span>{l.title}</span>
        <small>{count || ''}</small>
        <ChevronDown />
      </summary>
      {!stats ? (
        stats === null ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setStats(undefined);
              retry((n) => n + 1);
            }}
          >
            {t.dataFail} · {t.retry}
          </button>
        ) : (
          <p role="status">{t.loading}</p>
        )
      ) : (
        <>
          <p className="amenity-intro">
            {l.hint} {l.unknown}
          </p>
          {amenityGroups.map((group) => {
            const keys = group.ids.filter((k) => visible.includes(k));
            if (!keys.length) return null;
            return (
              <section key={group.key} className="amenity-section">
                <GroupTitle group={group} />
                {keys.map((k) => {
                  const enough = canFilterAmenity(stats, k);
                  return (
                    <div className="amenity-row" key={k}>
                      <div>
                        <strong>{l.names[k]}</strong>
                        <small>
                          {l.count} · {stats.known[k]} / {stats.total}
                        </small>
                      </div>
                      {enough ? (
                        <div
                          className="amenity-options"
                          role="group"
                          aria-label={l.names[k]}
                        >
                          {(['yes', 'no', 'unknown'] as const).map((v) => (
                            <button
                              type="button"
                              key={v}
                              data-amenity={k}
                              data-choice={v}
                              aria-pressed={value?.[k] === v}
                              onClick={() => update(toggle(value, k, v))}
                            >
                              {l.states[v]}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <small>{l.low}</small>
                      )}
                    </div>
                  );
                })}
                <Help group={group.key} />
              </section>
            );
          })}
        </>
      )}
    </details>
  );
}
export function AmenityDetails({
  facts,
  now,
}: {
  facts: AmenityFacts;
  now: number;
}) {
  const { lang, date } = useCopy(),
    l = amenityLabels[lang];
  return (
    <section className="venue-amenities">
      <h3>{l.title}</h3>
      {amenityGroups.map((group) => (
        <div key={group.key} className="amenity-section">
          <GroupTitle group={group} />
          <dl>
            {group.ids.map((k) => {
              const fact = facts[k],
                v = amenityValue(fact, now);
              const expired =
                fact?.validUntil && Date.parse(fact.validUntil) <= now;
              return (
                <div className="amenity-row" key={k}>
                  <dt>
                    {l.names[k]}
                    <small>
                      {fact
                        ? (expired ? l.outdated : l.checked) +
                          ' · ' +
                          date(expired ? fact.validUntil! : fact.checkedAt)
                        : l.missing}
                    </small>
                  </dt>
                  <dd data-state={v}>{l.states[v]}</dd>
                </div>
              );
            })}
          </dl>
          <Help group={group.key} />
        </div>
      ))}
    </section>
  );
}
