import { useState } from 'react';
import {
  Check,
  Search,
  Plus,
  ArrowRight,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import type { useCatalogue } from './catalogue';
import { blank } from './Controls';
import { ordered, story, type Order } from './guide';
import { useCopy } from './locale';
import { Photo } from './art';
import { Bill, Table, Loading } from './Results';

type Props = {
  anchor: string;
  ids: string[];
  change: (ids: string[]) => void;
  data: ReturnType<typeof useCatalogue>;
  review: boolean;
  point: () => void;
  origin: boolean;
  mobile: boolean;
  submit: () => void;
  edit: () => void;
  details: (id: string) => void;
};
export function ComparePlaces({
  anchor,
  ids,
  change,
  data,
  review,
  point,
  origin,
  mobile,
  submit,
  edit,
  details,
}: Props) {
  const { t, lang, count } = useCopy();
  const ua = lang === 'uk';
  const [query, search] = useState('');
  const [order, sort] = useState<Order>({
    field: 'standard',
    descending: false,
  });
  const places = data.data?.data ?? [];
  const selected = ids.flatMap((id) => places.filter((p) => p.id === id));
  const term = query.trim().toLowerCase();
  const list = places.filter((p) => {
    const s = story(p, lang);
    return (
      p.id !== anchor &&
      (s.title + ' ' + s.address).toLowerCase().includes(term)
    );
  });
  if (data.issue)
    return (
      <div className="message">
        <p>{t.failed}</p>
        <button className="secondary" onClick={data.retry}>
          <RefreshCw />
          {t.retry}
        </button>
      </div>
    );
  if (!data.data) return <Loading />;
  if (!selected.some((p) => p.id === anchor)) return <p>{t.missingPin}</p>;
  if (review)
    return (
      <>
        <div className="selection-head">
          <b>{count(selected.length)}</b>
          <button onClick={edit}>
            <Pencil />
            {ua ? 'Змінити вибір' : 'Edit selection'}
          </button>
        </div>
        {selected.length < 2 ? (
          <p>{t.missingPin}</p>
        ) : (
          <Table
            places={ordered(selected, order, lang)}
            long={false}
            criteria={blank}
            select={(p) => details(p.id)}
            order={order}
            sort={(field) =>
              sort({
                field,
                descending: order.field === field && !order.descending,
              })
            }
            point={point}
            origin={origin}
            mobile={mobile}
          />
        )}
      </>
    );
  const first = story(selected[0], lang);
  return (
    <>
      <div className="anchor-place">
        <Photo
          tile={first.tile}
          fallback={first.fallback}
          media={selected[0].cover}
        />
        <span>
          <small>{ua ? 'Порівняти з' : 'Compare with'}</small>
          <strong>{first.title}</strong>
        </span>
        <Bill p={selected[0]} />
      </div>
      <label className="place-search">
        <Search />
        <input
          type="search"
          aria-label={t.search}
          placeholder={ua ? 'Додати заклад за назвою' : 'Find another place'}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="picker-list">
        {list.map((p) => {
          const s = story(p, lang),
            on = ids.includes(p.id);
          return (
            <button
              key={p.id}
              aria-pressed={on}
              className="pick-place"
              data-pick={p.id}
              onClick={() =>
                change(on ? ids.filter((k) => k !== p.id) : [...ids, p.id])
              }
            >
              <Photo tile={s.tile} fallback={s.fallback} media={p.cover} />
              <span>
                <strong>{s.title}</strong>
                <small>{s.address}</small>
              </span>
              <i>{on ? <Check /> : <Plus />}</i>
            </button>
          );
        })}
        {!list.length && <p>{t.none}</p>}
      </div>
      <div className="actions">
        <button
          className="primary"
          data-return="compare-now"
          disabled={selected.length < 2}
          onClick={submit}
        >
          {selected.length < 2
            ? ua
              ? 'Виберіть ще заклад'
              : 'Select another place'
            : t.table + ' · ' + selected.length}
          {selected.length >= 2 && <ArrowRight />}
        </button>
      </div>
    </>
  );
}
