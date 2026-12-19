import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Dices,
  MapPin,
  RefreshCw,
  Shuffle,
  ReceiptText,
  Navigation,
  SearchX,
} from 'lucide-react';
import type { PlaceSummary } from '@underlocal/contracts/fynway';
import {
  CatalogueChanged,
  pickMatch,
  reasonFor,
} from '@underlocal/contracts/discovery';
import { fetchCatalogue } from './catalogue';
import type { Filters } from './Controls';
import { story } from './guide';
import { Photo } from './art';
import { useCopy } from './locale';
import './surprise.css';

export const discoveryEnabled = !!document.querySelector(
  'meta[name="fynway-discovery"][content="1"]',
);
export const drawCopy = {
  uk: {
    action: 'Обери за мене',
    title: 'Випадковий вибір',
    again: 'Інший заклад',
    more: 'Ще варіанти',
    one: 'Єдиний збіг',
    choices: 'У пошуку',
    open: 'Переглянути заклад',
    other: 'Інші випадкові збіги',
    method:
      'Обираємо навмання, без повторів поспіль. Реклама на вибір не впливає.',
    single:
      'Лише цей заклад відповідає умовам. Змініть фільтри, щоб побачити більше варіантів.',
    checking: 'Перевіряємо збіги…',
    changed: 'Каталог змінився під час пошуку. Спробуйте ще раз.',
    gone: 'Заклад уже недоступний або більше не відповідає умовам.',
    straight: 'по прямій',
    why: 'Чому цей заклад',
    reason: {
      category: 'Обрана категорія',
      feature: 'У ваших фільтрах',
      dish: 'Збіг у меню',
      budget: 'Середній чек у межах бюджету',
      radius: 'У межах радіуса',
      query: 'Збіг у назві або адресі.',
      filters: 'Заклад відповідає вибраним фільтрам.',
      catalogue: 'Вибрано з усього каталогу міста.',
    },
  },
  en: {
    action: 'Pick for me',
    title: 'Random pick',
    again: 'Pick another',
    more: 'More options',
    one: 'Only match',
    choices: 'Search results',
    open: 'View place',
    other: 'Other random matches',
    method:
      'We pick at random without repeating the last place. Ads have no effect on the pick.',
    single: 'Only this place matches. Change the filters to see more options.',
    checking: 'Checking matches…',
    changed: 'The catalogue changed during the search. Try again.',
    gone: 'This place is unavailable or no longer matches.',
    straight: 'in a straight line',
    why: 'Why this place',
    reason: {
      category: 'Selected category',
      feature: 'Selected filter',
      dish: 'Menu match',
      budget: 'Average bill within budget',
      radius: 'Within your radius',
      query: 'The name or address matches your search.',
      filters: 'This place matches your filters.',
      catalogue: 'Picked from all places in this city.',
    },
  },
};
type Choice = { place: PlaceSummary; reason: ReturnType<typeof reasonFor> };
type Draw = { choices: Choice[]; total: number; catalogVersion: string };
type Issue = 'gone' | 'changed' | 'unavailable';
type Intent = 'draw' | 'more' | 'open';

// Keep the current draw in the results flow while a detail or menu covers
// the panel. Never put coordinates, a list of places or a profile in history.
export function useSurprise(
  filters: Filters,
  active: boolean,
  details: (id: string) => void,
  refresh: () => void,
) {
  const [result, show] = useState<Draw>();
  const [issue, fail] = useState<Issue>();
  const [busy, wait] = useState(false);
  const request = useRef<AbortController | null>(null);

  function withdrawn() {
    show(undefined);
    fail('gone');
    void refresh();
  }
  async function run(intent: Intent, id?: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    wait(true);
    fail(undefined);
    try {
      const set = await fetchCatalogue(filters, signal, true);
      if (signal.aborted) return;
      const { catalogVersion, total } = set.meta;
      const find = (key: string) => set.data.find((p) => p.id === key);
      if (intent !== 'draw' && result) {
        if (id && !find(id)) return withdrawn();
        if (result.catalogVersion !== catalogVersion) {
          show(undefined);
          fail('changed');
          void refresh();
          return;
        }
      }
      if (intent === 'open' && id) {
        const choices = result!.choices.flatMap(({ place }) => {
          const next = find(place.id);
          return next
            ? [{ place: next, reason: reasonFor(next, filters) }]
            : [];
        });
        show({ choices, catalogVersion, total });
        details(id);
        return;
      }
      const primary = intent === 'more' && id ? find(id) : undefined;
      const pick = primary
        ? { id: primary.id, reason: reasonFor(primary, filters) }
        : pickMatch(set, filters, id);
      const choices: Choice[] = pick
        ? [{ place: find(pick.id)!, reason: pick.reason }]
        : [];
      if (intent === 'more') {
        const pool = set.data.filter((p) => p.id !== pick?.id);
        while (choices.length < 3 && pool.length) {
          const [place] = pool.splice(
            Math.floor(Math.random() * pool.length),
            1,
          );
          choices.push({ place, reason: reasonFor(place, filters) });
        }
      }
      show({ choices, total, catalogVersion });
    } catch (e) {
      if (!signal.aborted) {
        fail(e instanceof CatalogueChanged ? 'changed' : 'unavailable');
        show(undefined);
      }
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    show(undefined);
    fail(undefined);
    if (active) void run('draw');
    return () => request.current?.abort();
  }, [active, filters]);
  return { result, issue, busy, run, withdrawn };
}

export function SurpriseButton({ start }: { start: () => void }) {
  const { lang } = useCopy();
  return (
    <button className="draw-start" onClick={start} aria-haspopup="dialog">
      <Dices aria-hidden="true" />
      {drawCopy[lang].action}
    </button>
  );
}

function Explanation({ reason }: Pick<Choice, 'reason'>) {
  const { lang, price, length } = useCopy();
  const label = drawCopy[lang].reason[reason.key];
  let fact = '';
  switch (reason.key) {
    case 'category':
      fact = reason.category.label[lang];
      break;
    case 'feature':
      fact = reason.feature[lang];
      break;
    case 'budget':
      fact = price(reason.amount);
      break;
    case 'radius':
      fact = length(reason.meters);
      break;
    case 'dish': {
      const { name, priceMinor } = reason.item;
      fact =
        (name.lang === lang
          ? name.original
          : (name.translation ?? name.original)) +
        (priceMinor === null ? '' : ' · ' + price(priceMinor));
    }
  }
  return (
    <span className="draw-explanation">
      {label}
      {fact && (
        <>
          {' '}
          · <strong>{fact}</strong>
        </>
      )}
    </span>
  );
}

type Props = { draw: ReturnType<typeof useSurprise>; reset: () => void };
export function Surprise({ draw, reset }: Props) {
  const { lang, t, price, length, count } = useCopy(),
    c = drawCopy[lang];
  const { busy, result, issue, run } = draw;
  const choice = result?.choices[0];
  const firstAlternative = useRef<HTMLButtonElement>(null);
  const reveal = useRef(false);
  useEffect(() => {
    if (!busy && reveal.current) {
      reveal.current = false;
      firstAlternative.current?.focus();
    }
  }, [busy, result]);
  if (!result || !choice) {
    const waiting = !result && !issue;
    return (
      <div className="draw-empty" role={issue ? 'alert' : 'status'}>
        {waiting ? (
          <Dices aria-hidden="true" />
        ) : (
          <SearchX aria-hidden="true" />
        )}
        <h3>
          {waiting
            ? c.checking
            : issue === 'gone'
              ? c.gone
              : issue === 'changed'
                ? c.changed
                : issue
                  ? t.apiIssue
                  : t.none}
        </h3>
        {!waiting &&
          (issue ? (
            <button className="primary" onClick={() => void run('draw')}>
              <RefreshCw aria-hidden="true" />
              {t.retry}
            </button>
          ) : (
            <button className="primary" onClick={reset}>
              {t.resetAll}
            </button>
          ))}
      </div>
    );
  }
  const { place: p, reason } = choice;
  const s = story(p, lang);
  const single = result.total === 1;
  return (
    <div className="draw-content" aria-busy={busy}>
      <div className="draw-summary" aria-live="polite" aria-atomic="true">
        <span className="draw-count">
          <Dices aria-hidden="true" />
          {single ? c.one : c.choices + ' · ' + count(result.total)}
        </span>
        <div className="draw-place" key={p.id}>
          <Photo tile={s.tile} media={p.cover} />
          <div>
            <h3>{s.title}</h3>
            <span>
              <MapPin aria-hidden="true" />
              {s.address}
            </span>
            {p.temporaryClosed && (
              <strong className="draw-closed">{t.temporary}</strong>
            )}
          </div>
        </div>
        <div className="draw-facts">
          <span>
            <ReceiptText aria-hidden="true" />
            {p.averageBillMinor === null
              ? t.unknownBill
              : t.bill + ' · ' + price(p.averageBillMinor)}
          </span>
          {p.distanceMeters !== null && (
            <span>
              <Navigation aria-hidden="true" />
              {length(p.distanceMeters)} {c.straight}
            </span>
          )}
        </div>
        <div className="draw-why">
          <h4>{c.why}</h4>
          <Explanation reason={reason} />
          <p>{single ? c.single : c.method}</p>
        </div>
      </div>
      <div className="draw-actions">
        <button
          className="primary"
          data-return="draw-main"
          aria-disabled={busy}
          onClick={() => !busy && void run('open', p.id)}
        >
          {busy ? c.checking : c.open}
          <ArrowRight aria-hidden="true" />
        </button>
        {!single && (
          <button
            className="secondary"
            aria-disabled={busy}
            onClick={() => !busy && void run('draw', p.id)}
          >
            <Shuffle aria-hidden="true" />
            {c.again}
          </button>
        )}
        {!single && result.choices.length === 1 && (
          <button
            className="draw-more"
            aria-disabled={busy}
            onClick={() => {
              if (busy) return;
              reveal.current = true;
              void run('more', p.id);
            }}
          >
            {c.more}
          </button>
        )}
      </div>
      {result.choices.length > 1 && (
        <div className="draw-alternatives">
          <h4>{c.other}</h4>
          {result.choices.slice(1).map(({ place, reason }, index) => {
            const alt = story(place, lang);
            return (
              <button
                key={place.id}
                data-return={'draw-' + place.id}
                ref={index === 0 ? firstAlternative : undefined}
                aria-disabled={busy}
                onClick={() => !busy && void run('open', place.id)}
              >
                <Photo tile={alt.tile} media={place.cover} />
                <span>
                  <strong>{alt.title}</strong>
                  {reason.key === 'catalogue' ? (
                    <span className="draw-explanation">
                      {alt.address}
                      {place.averageBillMinor !== null &&
                        ' · ' + price(place.averageBillMinor)}
                    </span>
                  ) : (
                    <Explanation reason={reason} />
                  )}
                  {place.temporaryClosed && (
                    <strong className="draw-closed">{t.temporary}</strong>
                  )}
                </span>
                <ChevronRight aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
