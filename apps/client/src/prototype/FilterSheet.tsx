import { CuisineFlag } from './CuisineFlag';
import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Minus,
  Plus,
  Search,
  X,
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
export const featureCount = (v: Selection) =>
  (v.include?.length ?? 0) + (v.exclude?.length ?? 0);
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
}: {
  value: Selection;
  update: (v: Selection) => void;
}) {
  const { lang, t } = useCopy();
  return (
    <>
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
  submit: () => void;
}) {
  const copy = useCopy(),
    { t, lang } = copy;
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
  const [base, refresh] = useState<Filters>(() => ({
    ...value,
    include: undefined,
    exclude: undefined,
  }));
  useEffect(() => {
    if (
      base.q === q &&
      base.origin === origin &&
      base.category === category &&
      base.picks === picks &&
      base.averageBillMinMinor === averageBillMinMinor &&
      base.averageBillMaxMinor === averageBillMaxMinor &&
      base.radiusMeters === radiusMeters
    )
      return;
    const id = setTimeout(
      () =>
        refresh({
          q,
          origin,
          category,
          picks,
          averageBillMinMinor,
          averageBillMaxMinor,
          radiusMeters,
        }),
      220,
    );
    return () => clearTimeout(id);
  }, [
    base,
    q,
    origin,
    category,
    picks,
    averageBillMinMinor,
    averageBillMaxMinor,
    radiusMeters,
  ]);
  const preview = useCatalogue(base, true, true);
  const count =
    base.averageBillMaxMinor !== averageBillMaxMinor ||
    base.averageBillMinMinor !== averageBillMinMinor ||
    base.radiusMeters !== radiusMeters ||
    base.picks !== picks
      ? undefined
      : preview.data?.data.filter((p) =>
          matchesFeatures(
            p.features,
            value,
            selectedDishes(p.dishFeatures, value),
          ),
        ).length;
  const pending = !!radiusMeters && !origin;
  const any = featureCount(value) > 0;
  const labels = {
    include: lang === 'uk' ? 'Додати' : 'Include',
    exclude: lang === 'uk' ? 'Виключити' : 'Exclude',
  };
  const hint = lang === 'uk' ? 'Знайти фільтр' : 'Find a filter';
  const sections = groups
    .map((g, i) => ({
      ...g,
      Icon: icons[i],
      items: g.options.filter(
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
        {any && (
          <div className="active-tags">
            <Tags value={value} update={update} />
          </div>
        )}
        {!term && (
          <>
            <Choices available={available} value={value} update={update} />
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
                    ? (averageBillMinMinor || averageBillMaxMinor
                        ? ' · '
                        : '') + copy.length(radiusMeters)
                    : ''}
                </small>
                <ChevronDown />
              </summary>
              <Controls value={value} update={update} point={point} />
            </details>
          </>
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
                    <div className="criteria-key">
                      <span>{lang === 'uk' ? 'Збіги' : 'Matches'}</span>
                      <b>{labels.include}</b>
                      <b>{labels.exclude}</b>
                    </div>
                  )}
                  {items.map((o) => {
                    const state = value.include?.includes(o.key)
                      ? 'include'
                      : value.exclude?.includes(o.key)
                        ? 'exclude'
                        : '';
                    const n = preview.data?.data.filter((p) =>
                      offers(p, value, o.key),
                    ).length;
                    const name = (
                      <>
                        <span className="criterion-name">
                          {id === 'cuisine' && <CuisineFlag code={o.key} />}
                          {o[lang]}
                        </span>
                        <small>{n ?? '–'}</small>
                      </>
                    );
                    if (id === 'ingredients')
                      return (
                        <button
                          className="ingredient-row"
                          key={o.key}
                          data-feature={o.key}
                          aria-pressed={!!state}
                          onClick={() =>
                            update(toggle(value, o.key, 'include'))
                          }
                        >
                          {name}
                          <i>{state && <Check />}</i>
                        </button>
                      );
                    return (
                      <div className="criterion" data-state={state} key={o.key}>
                        {name}
                        {(['include', 'exclude'] as const).map((side) => (
                          <button
                            key={side}
                            className={'choose-' + side}
                            data-feature={
                              side === 'include' ? o.key : undefined
                            }
                            data-exclude={
                              side === 'exclude' ? o.key : undefined
                            }
                            title={labels[side] + ' · ' + o[lang]}
                            aria-label={labels[side] + ' · ' + o[lang]}
                            aria-pressed={side === state}
                            onClick={() => update(toggle(value, o.key, side))}
                          >
                            <i>
                              {side === 'exclude' ? (
                                <Minus />
                              ) : state === 'include' ? (
                                <Check />
                              ) : (
                                <Plus />
                              )}
                            </i>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
        {!sections.length && (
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
            update(blank);
            search('');
          }}
        >
          <RotateCcw />
          {t.reset}
        </button>
        <button className="primary" data-return="apply" onClick={submit}>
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
