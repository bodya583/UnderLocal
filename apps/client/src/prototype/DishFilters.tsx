import { useEffect, useState } from 'react';
import { Check, ChevronDown, Store, Utensils, X } from 'lucide-react';
import {
  parsePrice,
  requirementKeys,
  searchesMenu,
  type DishFilters as Selection,
  type Requirement,
} from '@underlocal/contracts/fynway';
import { dishLabels } from '../dishLabels';
import { useCopy } from './locale';
import type { Filters } from './Controls';

export function SearchScope({
  dish,
  change,
}: {
  dish: boolean;
  change: (dish: boolean) => void;
}) {
  const { lang, t } = useCopy();
  const l = dishLabels[lang];
  return (
    <label className="dish-scope" data-menu={dish}>
      {dish ? <Utensils /> : <Store />}
      <ChevronDown />
      <select
        value={dish ? 'menu' : 'place'}
        aria-label={l.mode}
        onChange={(e) => change(e.target.value === 'menu')}
      >
        <option value="place">{t.search}</option>
        <option value="menu">{l.name}</option>
      </select>
    </label>
  );
}
function flip(value: Selection, k: Requirement) {
  const keys = value.dishRequirements ?? [];
  return keys.includes(k) ? keys.filter((v) => v !== k) : [...keys, k];
}
type Props = { value: Filters; update: (change: Partial<Filters>) => void };
export function DishTags({
  value,
  update,
  showPlace,
}: Props & { showPlace: boolean }) {
  const { lang, t, price } = useCopy(),
    l = dishLabels[lang];
  const tag = (label: string, change: Partial<Filters>) => (
    <button
      className="tag-include dish-tag"
      key={label}
      onClick={() => update(change)}
      aria-label={t.remove + ' · ' + label}
    >
      <Utensils />
      <span>{label}</span>
      <X />
    </button>
  );
  return (
    <>
      {showPlace &&
        value.q.trim() &&
        tag((lang === 'uk' ? 'Заклад · ' : 'Place · ') + value.q, { q: '' })}
      {value.dishQuery?.trim() &&
        tag('«' + value.dishQuery.trim() + '»', { dishQuery: undefined })}
      {value.itemPriceMaxMinor != null &&
        tag(l.max + price(value.itemPriceMaxMinor), {
          itemPriceMaxMinor: undefined,
        })}
      {value.dishRequirements?.map((k) =>
        tag(l.criteria[k], { dishRequirements: flip(value, k) }),
      )}
    </>
  );
}
export function DishFilter({
  value,
  update,
  raw,
  setRaw,
  invalid,
  expandOnSearch,
}: Props & {
  expandOnSearch: boolean;
  raw: string;
  setRaw: (s: string) => void;
  invalid: boolean;
}) {
  const { lang, price } = useCopy(),
    l = dishLabels[lang];
  const [open, expand] = useState(expandOnSearch || searchesMenu(value));
  useEffect(() => {
    if (invalid || expandOnSearch) expand(true);
  }, [invalid, expandOnSearch]);
  return (
    <details
      className="range-fold dish-fold"
      open={open}
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>
        <Utensils />
        <span>{l.scope}</span>
        <small>
          {value.itemPriceMaxMinor != null
            ? l.max + price(value.itemPriceMaxMinor)
            : ''}
        </small>
        <ChevronDown />
      </summary>
      <div className="dish-inputs">
        <label>
          {l.name}
          <input
            value={value.dishQuery ?? ''}
            maxLength={80}
            type="search"
            onChange={(e) => update({ dishQuery: e.target.value })}
          />
        </label>
        <label>
          {l.price}
          <input
            inputMode="decimal"
            maxLength={12}
            placeholder="—"
            aria-invalid={invalid}
            value={raw}
            onChange={(e) => {
              const v = e.target.value;
              setRaw(v);
              const amount = parsePrice(v);
              if (amount !== null || !v.trim())
                update({ itemPriceMaxMinor: amount ?? undefined });
            }}
          />
        </label>
      </div>
      {invalid && <p role="alert">{l.amountError}</p>}
      <p>{l.hint}</p>
      <div className="dish-criteria">
        {requirementKeys.map((k) => {
          const on = !!value.dishRequirements?.includes(k);
          return (
            <button
              key={k}
              aria-pressed={on}
              onClick={() => update({ dishRequirements: flip(value, k) })}
            >
              {on && <Check />}
              {l.criteria[k]}
            </button>
          );
        })}
      </div>
      <p>{l.notice}</p>
    </details>
  );
}
