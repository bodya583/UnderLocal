import type { Venue } from '@underlocal/contracts';
import {
  Armchair,
  ArrowRight,
  Check,
  ChevronDown,
  CupSoda,
  Globe2,
  LayoutGrid,
  Leaf,
  Minus,
  Radius,
  RotateCcw,
  Search,
  ShoppingBag,
  Utensils,
  WheatOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CategoryArt } from './CategoryArt';
import {
  budgets,
  categories,
  featuresOf,
  filterCount,
  groups,
  inBudget,
  inCategory,
  matches,
  noFilters,
  type Filters,
} from './tagGroups';
import './filters.css';

// Іконки розділів у тому ж порядку, що й у FilterSheet.tsx з codex/fynway-mvp.
const icons = [
  Globe2,
  Leaf,
  WheatOff,
  Utensils,
  CupSoda,
  ShoppingBag,
  Armchair,
];
const labels = { include: 'Хочу', exclude: 'Виключити' } as const;

function toggle(f: Filters, key: string, side: 'include' | 'exclude'): Filters {
  const next = (s: 'include' | 'exclude') =>
    s === side && !f[s].includes(key)
      ? [...f[s], key]
      : f[s].filter((k) => k !== key);
  return { ...f, include: next('include'), exclude: next('exclude') };
}

// Активні вибори у вигляді плашок, як Tags у Fynway.
export function Tags({
  value,
  update,
}: {
  value: Filters;
  update: (f: Filters) => void;
}) {
  return (
    <>
      {groups.flatMap((g) =>
        g.options.map((opt) => {
          const side = value.include.includes(opt.key)
            ? 'include'
            : value.exclude.includes(opt.key)
              ? 'exclude'
              : null;
          return (
            side && (
              <button
                type="button"
                className={'tag-' + side}
                key={opt.key}
                onClick={() => update(toggle(value, opt.key, side))}
                aria-label={'Прибрати · ' + opt.uk}
              >
                {side === 'exclude' ? <Minus /> : <Check />}
                {opt.uk}
                <X />
              </button>
            )
          );
        }),
      )}
    </>
  );
}

export function FilterSheet({
  venues,
  value,
  onApply,
  onReset,
  onClose,
}: {
  venues: Venue[];
  value: Filters;
  onApply: (f: Filters) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Filters>(value);
  const [mode, setMode] = useState<'include' | 'exclude'>('include');
  const [query, search] = useState('');
  const [expanded, expand] = useState<string[]>([]);
  const [rangeOpen, showRange] = useState(!!value.billMax);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, []);

  const term = query.trim().toLowerCase();
  const match = (text: string) => text.toLowerCase().includes(term);
  const toggleGroup = (id: string) =>
    expand((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]));
  // Лічильники біля пунктів рахуємо серед закладів, що пройшли категорію й бюджет.
  const base = venues.filter(
    (v) => inCategory(v, draft.category) && inBudget(v, draft.billMax),
  );
  const offered = base.map(featuresOf);
  const count = venues.filter((v) => matches(v, draft)).length;
  const any = draft.include.length + draft.exclude.length > 0;
  const sections = groups
    .map((g, i) => ({
      ...g,
      Icon: icons[i],
      items: g.options.filter(
        (opt) =>
          match(g.uk) ||
          match(opt.uk) ||
          (g.id === 'ingredients' && /^(алерг|неперенос)/.test(term)),
      ),
    }))
    .filter((g) => g.items.length);
  const shownCategories = categories.filter((c) =>
    venues.some((v) => inCategory(v, c.key)),
  );

  return (
    <dialog
      ref={ref}
      className="filter-sheet"
      aria-labelledby="filter-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="filter-panel">
        <div className="filter-bar">
          <h2 id="filter-title">Фільтри</h2>
          <button
            type="button"
            className="icon close"
            aria-label="Закрити"
            onClick={onClose}
          >
            <X />
          </button>
        </div>

        <div className="filter-index">
          <label>
            <Search />
            <input
              type="search"
              placeholder="Знайти фільтр"
              aria-label="Знайти фільтр"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {term && (
            <button
              type="button"
              className="clear"
              aria-label="Скинути"
              onClick={() => search('')}
            >
              <X />
            </button>
          )}
        </div>

        <div className="filter-content" key={term ? 'search' : 'groups'}>
          {any && (
            <div className="active-tags">
              <Tags value={draft} update={setDraft} />
            </div>
          )}
          {!term && (
            <>
              <div className="filter-choices">
                <button
                  type="button"
                  aria-pressed={!draft.category}
                  onClick={() => setDraft((d) => ({ ...d, category: null }))}
                >
                  <LayoutGrid />
                  Усі
                </button>
                {shownCategories.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={draft.category === c.key}
                    data-category={c.key}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        category: d.category === c.key ? null : c.key,
                      }))
                    }
                  >
                    <CategoryArt kind={c.key} />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
              <details
                className="range-fold"
                open={rangeOpen}
                onToggle={(e) => showRange(e.currentTarget.open)}
              >
                <summary>
                  <Radius />
                  <span>Бюджет і відстань</span>
                  <small>
                    {draft.billMax ? `до ${draft.billMax} грн` : ''}
                  </small>
                  <ChevronDown />
                </summary>
                <div className="range-body">
                  <p>Середній чек на людину</p>
                  <div
                    className="choice-pills"
                    role="group"
                    aria-label="Бюджет"
                  >
                    {budgets.map((b) => (
                      <button
                        key={b}
                        type="button"
                        aria-pressed={draft.billMax === b}
                        data-state={draft.billMax === b ? 'include' : ''}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            billMax: d.billMax === b ? null : b,
                          }))
                        }
                      >
                        {draft.billMax === b && <Check />}
                        до {b} грн
                      </button>
                    ))}
                  </div>
                  <p className="filter-hint">
                    Відстань з’явиться разом із картою.
                  </p>
                </div>
              </details>
            </>
          )}
          {sections.map(({ id, Icon, items, uk }) => {
            const open = !!term || expanded.includes(id);
            const picked = items.filter(
              (x) =>
                draft.include.includes(x.key) || draft.exclude.includes(x.key),
            );
            return (
              <section key={id} className="facet">
                <button
                  type="button"
                  className="facet-title"
                  aria-expanded={open}
                  disabled={!!term}
                  onClick={() => toggleGroup(id)}
                >
                  <Icon />
                  {uk}
                  <small>{picked.length || ''}</small>
                  {!term && <ChevronDown />}
                </button>
                {open && (
                  <div className="facet-options">
                    {id === 'ingredients' && (
                      <p className="ingredient-help">
                        Усі позначки мають бути в одній страві чи напої.
                        Безлактозне молоко може містити молочний білок. За
                        алергії уточніть склад і ризик контакту з алергенами в
                        закладі.
                      </p>
                    )}
                    {id === 'cuisine' && (
                      <p>Підійде будь-яка з вибраних кухонь.</p>
                    )}
                    {id !== 'ingredients' && (
                      <div className="polarity" role="group" aria-label={uk}>
                        {(['include', 'exclude'] as const).map((side) => (
                          <button
                            type="button"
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
                      {items.map((opt) => {
                        const state = draft.include.includes(opt.key)
                          ? 'include'
                          : draft.exclude.includes(opt.key)
                            ? 'exclude'
                            : '';
                        const action = id === 'ingredients' ? 'include' : mode;
                        const n = offered.filter((f) => f.has(opt.key)).length;
                        return (
                          <button
                            type="button"
                            key={opt.key}
                            data-state={state}
                            aria-pressed={!!state}
                            aria-label={
                              (state === action ? 'Прибрати' : labels[action]) +
                              ' · ' +
                              opt.uk
                            }
                            onClick={() =>
                              setDraft((d) => toggle(d, opt.key, action))
                            }
                          >
                            {state === 'include' ? (
                              <Check />
                            ) : state === 'exclude' ? (
                              <Minus />
                            ) : null}
                            {opt.uk}
                            <small>{n}</small>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
          {!sections.length && (
            <p className="filter-note">
              Такого фільтра немає. Спробуйте інше слово.
            </p>
          )}
        </div>

        <div className="filter-actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setDraft(noFilters);
              setMode('include');
              search('');
              onReset();
            }}
          >
            <RotateCcw />
            Скинути
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => onApply(draft)}
          >
            {filterCount(draft) ? `Показати · ${count}` : 'Застосувати'}
            <ArrowRight />
          </button>
        </div>
      </div>
    </dialog>
  );
}
