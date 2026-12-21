import { Presets } from './ProfileTools';
import { reviewsEnabled } from '../reviewsEnabled';
import { Star } from 'lucide-react';
import { counterLabels, countersEnabled } from './counterLabels';
import { calendarEnabled, calendarLabels } from '../calendarLabels';
import './calendar.css';
import { AmenityFilters, AmenityTags } from './Amenities';
import {
  amenitiesEnabled,
  showClassic,
  matchingAmenities,
} from '../amenityLabels';
import type { AmenitySelection } from '@underlocal/contracts/fynway';
import { dishesEnabled, dishLabels } from '../dishLabels';
import { DishFilter, DishTags } from './DishFilters';
import { CuisineFlag } from './CuisineFlag';
import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Minus,
  Search,
  X,
  Clock3,
  Fuel,
  Globe2,
  Leaf,
  WheatOff,
  Utensils,
  CupSoda,
  ShoppingBag,
  Armchair,
  Radius,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import {
  groups,
  parsePrice,
  searchesMenu,
  type DishFilters,
  options,
  matchesFeatures,
  type Feature,
  type Selection,
} from '@underlocal/contracts/fynway';
import { offers, selectedDishes } from './searchChoices';
import { useCatalogue } from './catalogue';
import { useCopy } from './locale';
import { blank, Controls, Choices, budgetText, type Filters } from './Controls';
const icons = [
  Globe2,
  Leaf,
  WheatOff,
  Utensils,
  CupSoda,
  ShoppingBag,
  Armchair,
];
export const featureCount = (
  v: Selection &
    DishFilters & {
      amenities?: AmenitySelection;
      cityListings?: true;
      minRating?: number;
      lateOpen?: true;
      openAt?: string;
      stationFood?: true;
    },
) =>
  Number(!!v.cityListings) +
  Number(!!v.minRating) +
  Number(!!v.lateOpen || !!v.openAt) +
  Number(!!v.stationFood) +
  Object.keys(v.amenities ?? {}).length +
  Number(!!v.dishQuery?.trim()) +
  Number(v.itemPriceMaxMinor != null) +
  (v.dishRequirements?.length ?? 0) +
  (v.include?.length ?? 0) +
  (v.exclude?.length ?? 0);
function toggle(
  v: Selection,
  k: Feature,
  target: 'include' | 'exclude',
): Selection {
  const next = (side: 'include' | 'exclude') => {
    const keys = v[side] ?? [];
    return side === target && !keys.includes(k)
      ? [...keys, k]
      : keys.filter((t) => t !== k);
  };
  return { include: next('include'), exclude: next('exclude') };
}
export function Tags({
  value,
  update,
  showPlace = true,
}: {
  showPlace?: boolean;
  value: Filters;
  update: (v: Partial<Filters>) => void;
}) {
  const { lang, t } = useCopy();
  return (
    <>
      {dishesEnabled && (
        <DishTags value={value} update={update} showPlace={showPlace} />
      )}
      {value.cityListings && (
        <button
          className="tag-include"
          onClick={() => update({ cityListings: undefined })}
        >
          {lang === 'uk' ? 'Заклади Житомира' : 'Local venues'}
          <X />
        </button>
      )}
      {value.minRating && (
        <button
          className="tag-include"
          onClick={() => update({ minRating: undefined })}
          aria-label={t.remove + ' · ' + t.byRating}
        >
          <Star />
          {value.minRating.toLocaleString(lang)}+<X />
        </button>
      )}
      {value.stationFood && (
        <button
          className="tag-include"
          onClick={() => update({ stationFood: undefined })}
          aria-label={t.remove + ' · ' + counterLabels[lang].kind}
        >
          <Fuel />
          {counterLabels[lang].kind}
          <X />
        </button>
      )}
      {(value.lateOpen || value.openAt) && (
        <button
          className="tag-include"
          onClick={() => update({ lateOpen: undefined, openAt: undefined })}
          aria-label={
            t.remove +
            ' · ' +
            calendarLabels[lang].late.replace('22:00', value.openAt ?? '22:00')
          }
        >
          <Clock3 />
          {calendarLabels[lang].late.replace('22:00', value.openAt ?? '22:00')}
          <X />
        </button>
      )}
      <AmenityTags value={value.amenities} update={update} />
      {options.map((o) => {
        const side = value.include?.includes(o.key)
          ? 'include'
          : value.exclude?.includes(o.key)
            ? 'exclude'
            : null;
        return (
          side && (
            <button
              className={'tag-' + side}
              key={o.key}
              onClick={() => update(toggle(value, o.key, side))}
              aria-label={t.remove + ' · ' + o[lang]}
            >
              {side === 'exclude' ? <Minus /> : <Check />}
              {o[lang]}
              <X />
            </button>
          )
        );
      })}
    </>
  );
}
export function FilterSheet({
  value,
  update,
  available,
  point,
  submit,
  returning,
}: {
  returning: boolean;
  value: Filters;
  update: (v: Partial<Filters>) => void;
  available?: string[];
  point: () => void;
  submit: (value?: Filters) => void;
}) {
  const copy = useCopy(),
    { t, lang } = copy;
  const [mode, setMode] = useState<'include' | 'exclude'>('include');
  const [query, search] = useState('');

  const [expanded, expand] = useState<string[]>([]);
  const term = query.trim().toLowerCase();
  const match = (text: string) => text.toLowerCase().includes(term);
  const toggleGroup = (id: string) =>
    expand((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]));
  const {
    q,
    origin,
    category,
    picks,
    averageBillMinMinor,
    averageBillMaxMinor,
    radiusMeters,
  } = value;
  const [rangeOpen, showRange] = useState(
    !!(returning || radiusMeters || averageBillMaxMinor || averageBillMinMinor),
  );
  const byDish = searchesMenu(value);
  const [raw, setRaw] = useState(
    value.itemPriceMaxMinor == null
      ? ''
      : String(value.itemPriceMaxMinor / 100),
  );
  const invalid = !!raw.trim() && parsePrice(raw) === null;
  useEffect(() => {
    if (value.itemPriceMaxMinor == null) setRaw('');
  }, [value.itemPriceMaxMinor]);
  // Avoid recomputing all venue facet counts on each keystroke. When a dish
  // is active, only the server has the evidence to determine the exact count.
  const [base, refresh] = useState<Filters>(() =>
    byDish ? value : { ...value, include: undefined, exclude: undefined },
  );
  const pendingChange = byDish
    ? base !== value
    : searchesMenu(base) ||
      base.cityListings !== value.cityListings ||
      base.minRating !== value.minRating ||
      base.stationFood !== value.stationFood ||
      base.lateOpen !== value.lateOpen ||
      base.openAt !== value.openAt ||
      base.amenities !== value.amenities ||
      base.q !== q ||
      base.origin !== origin ||
      base.category !== category ||
      base.picks !== picks ||
      base.averageBillMinMinor !== averageBillMinMinor ||
      base.averageBillMaxMinor !== averageBillMaxMinor ||
      base.radiusMeters !== radiusMeters;
  useEffect(() => {
    if (!pendingChange) return;
    const id = setTimeout(
      () =>
        refresh(
          byDish ? value : { ...value, include: undefined, exclude: undefined },
        ),
      220,
    );
    return () => clearTimeout(id);
  }, [value, byDish, pendingChange]);
  const preview = useCatalogue(base, true, true);
  const count =
    pendingChange || invalid
      ? undefined
      : byDish
        ? preview.data?.meta.total
        : preview.data?.data.filter((p) =>
            matchesFeatures(
              p.features,
              value,
              selectedDishes(p.dishFeatures, value),
            ),
          ).length;
  const pending = !!radiusMeters && !origin;
  const any =
    featureCount(value) > 0 ||
    !!q.trim() ||
    !!value.category ||
    !!value.picks?.length ||
    !!value.radiusMeters ||
    !!value.averageBillMinMinor ||
    value.averageBillMaxMinor != null;
  const labels = {
    include: lang === 'uk' ? 'Хочу' : 'Include',
    exclude: lang === 'uk' ? 'Виключити' : 'Exclude',
  };
  const hint = lang === 'uk' ? 'Знайти фільтр' : 'Find a filter';
  const menuSection =
    dishesEnabled &&
    (invalid ||
      Object.values(dishLabels).some((l) =>
        [l.scope, l.name, l.price, ...Object.values(l.criteria)].some(match),
      ));
  const showCounter =
    countersEnabled &&
    [
      counterLabels.uk.kind,
      counterLabels.en.kind,
      'заправка',
      'gas station',
      'кава на азс',
    ].some(match);
  const showRating =
    reviewsEnabled &&
    ['рейтинг', 'оцінка', 'відгуки', 'reviews', 'rating'].some(match);
  const showTime =
    calendarEnabled &&
    [
      'пізно',
      'відчинено',
      'графік',
      'час',
      'сьогодні',
      'time',
      'today',
      'hours',
      'late',
      'open',
      ...Object.values(calendarLabels).flatMap((l) => [l.late, l.lateHint]),
    ].some(match);
  const visibleAmenities = amenitiesEnabled ? matchingAmenities(term) : [];
  const sections = groups
    .map((g, i) => ({
      ...g,
      Icon: icons[i],
      items: g.options
        .filter((o) => showClassic(o.key))
        .filter(
          (o) =>
            match(g[lang]) ||
            match(o.uk) ||
            match(o.en) ||
            (g.id === 'ingredients' &&
              (/^(алерг|аллерг|неперенос|allerg|intoler)/.test(term) ||
                (term.includes('лактоз') && o.uk.includes('лактоз')))),
        ),
    }))
    .filter((g) => g.items.length);
  return (
    <>
      <div className="filter-index">
        <label>
          <Search />
          <input
            type="search"
            placeholder={hint}
            aria-label={hint}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {term && (
          <button aria-label={t.reset} onClick={() => search('')}>
            <X />
          </button>
        )}
      </div>
      <div className="filter-content" key={term ? 'search' : 'groups'}>
        {!term && (
          <Presets
            disabled={invalid}
            value={value}
            apply={(filters, run) => {
              if (run) {
                submit(filters);
                return;
              }
              update(filters);
              setRaw(
                filters.itemPriceMaxMinor == null
                  ? ''
                  : String(filters.itemPriceMaxMinor / 100),
              );
            }}
          />
        )}
        {any && (
          <div className="active-tags">
            <Tags value={value} update={update} />
          </div>
        )}
        {!term && (
          <Choices
            illustrated
            available={available}
            value={value}
            update={update}
          />
        )}
        {!term &&
          !!document.querySelector('meta[name=fynway-city-listings]') && (
            <div className="city-filter">
              <button
                type="button"
                aria-pressed={!!value.cityListings}
                onClick={() =>
                  update({
                    cityListings: value.cityListings ? undefined : true,
                  })
                }
              >
                <span>
                  {lang === 'uk'
                    ? 'Лише заклади з адресами на сайтах'
                    : 'Only venues with listed addresses'}
                </span>
                <i aria-hidden="true">
                  {value.cityListings && <Check size={15} />}
                </i>
              </button>
              {value.cityListings && (
                <small>
                  {lang === 'uk'
                    ? 'Дані з відкритих меню. Для пошуку за ціною оберіть страву або приберіть обмеження середнього чека.'
                    : 'Public menus. Filter by dish price or clear the average bill limit.'}
                </small>
              )}
            </div>
          )}
        {showRating && (
          <div className="rating-filter" role="group" aria-label={t.byRating}>
            <strong>{lang === 'uk' ? 'Оцінка від' : 'Minimum rating'}</strong>
            {[3.5, 4, 4.5].map((n) => (
              <button
                key={n}
                aria-pressed={value.minRating === n}
                onClick={() =>
                  update({ minRating: value.minRating === n ? undefined : n })
                }
              >
                <Star aria-hidden size={14} fill="currentColor" />
                {n.toLocaleString(lang)}+
              </button>
            ))}
          </div>
        )}
        {menuSection && (
          <DishFilter
            value={value}
            update={update}
            raw={raw}
            setRaw={setRaw}
            invalid={invalid}
            expandOnSearch={!!term}
          />
        )}
        {!term && (
          <details
            className="range-fold"
            open={rangeOpen}
            onToggle={(e) => showRange(e.currentTarget.open)}
          >
            <summary>
              <Radius />
              <span>
                {lang === 'uk' ? 'Бюджет і відстань' : 'Budget & distance'}
              </span>
              <small>
                {averageBillMinMinor || averageBillMaxMinor
                  ? budgetText(value, copy)
                  : ''}
                {radiusMeters
                  ? (averageBillMinMinor || averageBillMaxMinor ? ' · ' : '') +
                    copy.length(radiusMeters)
                  : ''}
              </small>
              <ChevronDown />
            </summary>
            <Controls value={value} update={update} point={point} />
          </details>
        )}
        {showCounter && (
          <button
            className="late-choice counter-choice"
            type="button"
            aria-pressed={!!value.stationFood}
            onClick={() =>
              update({ stationFood: value.stationFood ? undefined : true })
            }
          >
            <Fuel aria-hidden="true" />
            <span>
              {counterLabels[lang].kind}
              <small>{counterLabels[lang].hint}</small>
            </span>
            <i aria-hidden="true">{value.stationFood && <Check />}</i>
          </button>
        )}
        {showTime && (
          <section className="choose-hour">
            <label htmlFor="time-today">
              <Clock3 size={18} />
              {lang === 'uk' ? 'Відчинено сьогодні о' : 'Open today at'}
            </label>
            <input
              id="time-today"
              lang={lang}
              type="time"
              value={value.openAt ?? (value.lateOpen ? '22:00' : '')}
              onChange={(e) =>
                update({
                  openAt: e.currentTarget.value || undefined,
                  lateOpen: undefined,
                })
              }
            />
            <div>
              {['08:00', '13:00', '18:00', '22:00'].map((time) => {
                const active =
                  value.openAt === time ||
                  (!!value.lateOpen && time === '22:00');
                return (
                  <button
                    key={time}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      update({
                        lateOpen: undefined,
                        openAt: active ? undefined : time,
                      })
                    }
                  >
                    {time}
                  </button>
                );
              })}
              {(value.openAt || value.lateOpen) && (
                <button
                  type="button"
                  aria-label={t.remove}
                  onClick={() =>
                    update({ openAt: undefined, lateOpen: undefined })
                  }
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <small>{calendarLabels[lang].lateHint}</small>
          </section>
        )}
        {!!visibleAmenities.length && (
          <AmenityFilters
            value={value.amenities}
            update={update}
            visible={visibleAmenities}
            searching={!!term}
          />
        )}
        {sections.map(({ id, Icon, items, ...g }) => {
          const open = !!term || expanded.includes(id);

          const picked = items.filter(
            (o) =>
              value.include?.includes(o.key) || value.exclude?.includes(o.key),
          );
          return (
            <section key={id} className="facet">
              <button
                className="facet-title"
                aria-expanded={open}
                disabled={!!term}
                onClick={(e) => {
                  const button = e.currentTarget;
                  toggleGroup(id);
                  if (!open)
                    requestAnimationFrame(() =>
                      button.scrollIntoView({
                        block: 'start',
                        behavior: matchMedia('(prefers-reduced-motion: reduce)')
                          .matches
                          ? 'instant'
                          : 'smooth',
                      }),
                    );
                }}
              >
                <Icon />
                {g[lang]}
                <small>{picked.length || ''}</small>
                {!term && <ChevronDown />}
              </button>
              {open && (
                <div className="facet-options">
                  {id === 'ingredients' && (
                    <p className="ingredient-help">
                      {lang === 'uk'
                        ? 'Усі позначки мають бути в одній страві чи напої. Безлактозне молоко може містити молочний білок. За алергії уточніть склад і ризик контакту з алергенами в закладі.'
                        : 'We check tags on one dish or drink. Lactose-free milk may contain milk protein. Ask the venue about ingredients and cross-contact.'}
                    </p>
                  )}
                  {id === 'cuisine' && (
                    <p>
                      {lang === 'uk'
                        ? 'Підійде будь-яка з вибраних кухонь.'
                        : 'Any selected cuisine matches.'}
                    </p>
                  )}
                  {id !== 'ingredients' && (
                    <div className="polarity" role="group" aria-label={g[lang]}>
                      {(['include', 'exclude'] as const).map((side) => (
                        <button
                          key={side}
                          aria-pressed={mode === side}
                          onClick={() => setMode(side)}
                        >
                          {side === 'include' ? <Check /> : <Minus />}
                          {labels[side]}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="choice-pills">
                    {items.map((o) => {
                      const state = value.include?.includes(o.key)
                        ? 'include'
                        : value.exclude?.includes(o.key)
                          ? 'exclude'
                          : '';
                      const action = id === 'ingredients' ? 'include' : mode;
                      const n =
                        byDish || pendingChange
                          ? undefined
                          : preview.data?.data.filter((p) =>
                              offers(p, value, o.key),
                            ).length;
                      return (
                        <button
                          key={o.key}
                          data-feature={o.key}
                          data-state={state}
                          aria-pressed={!!state}
                          aria-label={
                            (state === action ? t.remove : labels[action]) +
                            ' · ' +
                            o[lang]
                          }
                          onClick={() => update(toggle(value, o.key, action))}
                        >
                          {state === 'include' ? (
                            <Check />
                          ) : state === 'exclude' ? (
                            <Minus />
                          ) : null}
                          {id === 'cuisine' && <CuisineFlag code={o.key} />}
                          {o[lang]}
                          {n !== undefined && <small>{n}</small>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          );
        })}
        {!showCounter &&
          !showRating &&
          !showTime &&
          !menuSection &&
          !sections.length &&
          !visibleAmenities.length && (
            <p className="filter-note">
              {lang === 'uk'
                ? 'Такого фільтра немає. Спробуйте інше слово.'
                : 'No matching filters. Try another word.'}
            </p>
          )}
      </div>
      <div className="actions">
        <button
          className="secondary"
          onClick={() => {
            setRaw('');
            update(
              dishesEnabled ||
                amenitiesEnabled ||
                calendarEnabled ||
                countersEnabled
                ? { ...blank, origin: value.origin }
                : blank,
            );
            setMode('include');
            search('');
          }}
        >
          <RotateCcw />
          {t.reset}
        </button>
        <button
          className="primary"
          disabled={invalid}
          data-return="apply"
          onClick={() => submit()}
        >
          {pending
            ? t.choose
            : count === undefined
              ? t.apply
              : (lang === 'uk' ? 'Показати' : 'Show') + ' · ' + count}
          <ArrowRight />
        </button>
      </div>
    </>
  );
}
