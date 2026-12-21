import { Shared } from './Shared';
import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  MapPin,
  Pencil,
  Trash2,
  UserRound,
  X,
  Star,
} from 'lucide-react';
import { type Preferences, savedFilters } from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
import { guestRequest, guestView, useGuest, session } from './guest';
import { artwork } from './CategoryArt';
import { blank, type Filters } from './Controls';
import './profileTools.css';

const enabled = !!document.querySelector('meta[name="fynway-profile"]');
type Data = {
  member: string;
  version: number;
  settings: Preferences;
  suggestions: { id: string; name: string }[];
  names: Record<string, string>;
  reviews: {
    id: string;
    text: string;
    score: number;
    state: string;
    updated: string;
    reply?: string;
    photo?: boolean;
  }[];
};
function useProfile(details = false) {
  const endpoint = details ? 'preferences?details=1' : 'preferences';
  const { account } = useGuest(),
    { lang } = useCopy();
  const [value, set] = useState<Data>(),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [version, change] = useState(0);
  const [confirmed, confirm] = useState(false);
  useEffect(() => {
    if (confirmed) {
      const timer = setTimeout(() => confirm(false), 2200);
      return () => clearTimeout(timer);
    }
  }, [confirmed]);
  const member = enabled ? account?.member : undefined;
  const data = member && value?.member === member ? value : undefined;
  useEffect(() => {
    set(undefined);
    fail('');
    if (!member) return;
    let alive = true;
    guestRequest<Data>(endpoint)
      .then((next) => {
        if (alive && next.member === member) set(next);
      })
      .catch(() => {
        if (alive)
          fail(
            lang === 'uk' ? 'Профіль не завантажено' : 'Profile unavailable',
          );
      });
    return () => {
      alive = false;
    };
  }, [member, version, lang, endpoint]);
  async function save(changes: Partial<Preferences>) {
    if (!account || !data || busy || session().account?.member !== member)
      return false;
    fail('');
    setConflict(false);
    confirm(false);
    lock(true);
    try {
      const next = await guestRequest<Data>(
        endpoint,
        { version: data.version, settings: { ...data.settings, ...changes } },
        account.csrf,
      );
      if (next.member !== member) return false;
      set(next);
      confirm(true);
      window.dispatchEvent(
        new CustomEvent('fynway:preferences', { detail: next }),
      );
      return true;
    } catch (err) {
      if ((err as Error).message === 'CONFLICT') {
        setConflict(true);
        change((v) => v + 1);
        return false;
      }
      fail(
        lang === 'uk'
          ? 'Не вдалося зберегти. Оновіть дані.'
          : 'Could not save. Refresh your data.',
      );
      return false;
    } finally {
      lock(false);
    }
  }
  const status =
    member && !data && !error ? (
      <small role="status">
        {lang === 'uk' ? 'Завантажуємо профіль…' : 'Loading profile…'}
      </small>
    ) : conflict ? (
      <small role="alert">
        {lang === 'uk'
          ? 'Профіль змінився. Дані оновлено, повторіть дію.'
          : 'Profile updated elsewhere. Please retry your change.'}
      </small>
    ) : error ? (
      <button className="profile-error" onClick={() => change((v) => v + 1)}>
        {error}
      </button>
    ) : null;
  useEffect(() => {
    const sync = (ev: Event) => {
      const next = (ev as CustomEvent<Data>).detail;
      if (next.member !== member) return;
      set((old) =>
        old && old.version < next.version
          ? { ...old, settings: next.settings, version: next.version }
          : old,
      );
    };
    window.addEventListener('fynway:preferences', sync);
    return () => window.removeEventListener('fynway:preferences', sync);
  }, [member]);
  return {
    data,
    save,
    busy,
    account,
    uk: lang === 'uk',
    status:
      status ??
      (confirmed ? (
        <small className="pf-success" role="status">
          {lang === 'uk' ? 'Збережено' : 'Saved'}
        </small>
      ) : null),
  };
}

export function Presets({
  value,
  apply,
  disabled,
}: {
  value: Filters;
  apply: (filters: Filters, run: boolean) => void;
  disabled: boolean;
}) {
  const { data, account, uk, busy, save, status } = useProfile();
  const [name, rename] = useState(''),
    [editing, edit] = useState<number>(),
    [issue, fail] = useState('');
  const presets = data?.settings.presets ?? [];
  if (!enabled) return null;
  const title = uk ? 'Мої фільтри' : 'My filters';
  const cancel = () => {
    edit(undefined);
    rename('');
    fail('');
  };
  return (
    <section className="profile-tools presets">
      {status}
      {presets.length > 0 && (
        <div className="preset-row">
          {presets.map((p) => (
            <button
              key={p.name}
              onClick={() =>
                apply({ ...blank, ...p.filters, origin: value.origin }, true)
              }
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <details
        onToggle={(e) => {
          if (!e.currentTarget.open) cancel();
        }}
      >
        <summary>
          <BookmarkPlus size={17} />
          {uk ? 'Зберегти фільтри' : 'Save filters'}
        </summary>
        {!account ? (
          <button className="secondary" onClick={() => guestView('login')}>
            {uk ? 'Увійти до профілю' : 'Sign in'}
          </button>
        ) : (
          data && (
            <>
              <small>
                {uk
                  ? 'Збережемо параметри без вашого місця.'
                  : 'Your location will not be saved.'}
              </small>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const saved = savedFilters.safeParse(
                    Object.fromEntries(
                      Object.entries(value).filter(
                        ([k]) => k in savedFilters.shape,
                      ),
                    ),
                  );
                  const label = name.trim();
                  if (
                    !label ||
                    !saved.success ||
                    presets.some(
                      (p, i) =>
                        i !== editing &&
                        p.name.toLowerCase() === label.toLowerCase(),
                    )
                  ) {
                    fail(
                      uk
                        ? 'Перевірте назву та параметри.'
                        : 'Check the name and filters.',
                    );
                    return;
                  }
                  const next = presets.slice();
                  next[editing ?? next.length] = {
                    name: label,
                    filters: saved.data,
                  };
                  if (
                    await save({
                      presets: next,
                      ...(editing !== undefined &&
                      data.settings.preferred === presets[editing]?.name
                        ? { preferred: label }
                        : {}),
                    })
                  )
                    cancel();
                }}
              >
                <input
                  required
                  value={name}
                  maxLength={42}
                  placeholder={
                    uk ? 'Наприклад, кава до 100 ₴' : 'Coffee under ₴100'
                  }
                  aria-label={title}
                  onChange={(e) => rename(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={
                    busy ||
                    disabled ||
                    (editing === undefined && presets.length >= 15)
                  }
                >
                  {editing != null
                    ? uk
                      ? 'Оновити'
                      : 'Update'
                    : uk
                      ? 'Зберегти'
                      : 'Save'}
                </button>
                {editing != null && (
                  <button
                    type="button"
                    aria-label={uk ? 'Скасувати' : 'Cancel'}
                    onClick={cancel}
                  >
                    <X />
                  </button>
                )}
              </form>
              {presets.length > 0 && (
                <small>
                  {uk
                    ? 'Зірочка додає вподобання та бюджет до швидкого пошуку. Категорію та радіус ви обираєте щоразу.'
                    : 'Star a preset to use its preferences and budget in quick search. Choose category and distance each time.'}
                </small>
              )}
              {issue && <small role="alert">{issue}</small>}
              {presets.map((p, i) => (
                <div className="pf-line" key={p.name}>
                  <span>{p.name}</span>
                  <button
                    disabled={busy}
                    aria-pressed={data.settings.preferred === p.name}
                    title={
                      uk
                        ? 'Застосовувати під час швидкого пошуку'
                        : 'Apply in quick search'
                    }
                    onClick={() =>
                      save({
                        preferred:
                          data.settings.preferred === p.name
                            ? undefined
                            : p.name,
                      })
                    }
                  >
                    <Star
                      fill={
                        data.settings.preferred === p.name
                          ? 'currentColor'
                          : 'none'
                      }
                    />
                  </button>
                  <button
                    title={
                      uk
                        ? 'Змінити назву й параметри'
                        : 'Replace with current filters'
                    }
                    disabled={busy}
                    onClick={() => {
                      apply(
                        { ...blank, ...p.filters, origin: value.origin },
                        false,
                      );
                      rename(p.name);
                      edit(i);
                    }}
                  >
                    <Pencil />
                  </button>
                  <button
                    title={uk ? 'Видалити' : 'Delete'}
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await save({
                          presets: presets.filter((_, idx) => idx !== i),
                        })
                      )
                        cancel();
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          )
        )}
      </details>
    </section>
  );
}

function toggle(ids: string[], id: string) {
  return ids.includes(id)
    ? ids.filter((v) => v !== id)
    : [id, ...ids].slice(0, 100);
}
export function VisitActions({ id }: { id: string }) {
  const { data, uk, save, busy, status } = useProfile();
  const s = data?.settings;
  const recorded = useRef('');
  const [name, setName] = useState('');
  useEffect(() => {
    if (s?.history && recorded.current !== id && !busy && s.recent[0] !== id) {
      recorded.current = id;
      void save({
        recent: [id, ...s.recent.filter((v) => v !== id)].slice(0, 20),
      });
    }
  }, [s, id, busy]);
  if (!s) return status;
  return (
    <section className="profile-tools">
      {status}
      <Shared place={id} />
      <div className="preset-row">
        {(['wanted', 'visited'] as const).map((key) => (
          <button
            key={key}
            disabled={busy}
            aria-pressed={s[key].includes(id)}
            onClick={() =>
              save({
                [key]: toggle(s[key], id),
                ...(key === 'visited' && !s.visited.includes(id)
                  ? { wanted: s.wanted.filter((v) => v !== id) }
                  : {}),
              })
            }
          >
            {key === 'visited' ? <Check /> : <MapPin />}
            {key === 'wanted'
              ? uk
                ? 'Хочу відвідати'
                : 'Want to visit'
              : uk
                ? 'Відвідано'
                : 'Visited'}
          </button>
        ))}
      </div>
      <details>
        <summary>
          <BookmarkPlus />
          {uk ? 'Додати до добірки' : 'Add to a collection'}
        </summary>
        <div className="preset-row">
          {s.collections.map((c, i) => (
            <button
              disabled={busy}
              key={c.name}
              aria-pressed={c.ids.includes(id)}
              onClick={() =>
                save({
                  collections: s.collections.map((v, j) =>
                    j === i ? { ...v, ids: toggle(v.ids, id) } : v,
                  ),
                })
              }
            >
              {c.name}
            </button>
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await save({
                collections: [
                  ...s.collections,
                  { name: name.trim(), ids: [id] },
                ],
              })
            )
              setName('');
          }}
        >
          <input
            maxLength={42}
            aria-label={uk ? 'Нова добірка' : 'New collection'}
            placeholder={uk ? 'Назва добірки' : 'Collection name'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="secondary"
            disabled={
              busy ||
              !name.trim() ||
              s.collections.length >= 15 ||
              s.collections.some(
                (c) => c.name.toLowerCase() === name.trim().toLowerCase(),
              )
            }
          >
            {uk ? 'Створити' : 'Create'}
          </button>
        </form>
      </details>
    </section>
  );
}

export function ProfileTools() {
  const { data, uk, save, busy, status } = useProfile(true);
  const s = data?.settings;
  if (!data || !s) return status;
  const names = (ids: string[], remove: (id: string) => void) =>
    ids.length ? (
      ids.map((id) => (
        <div key={id} className="pf-line">
          {data.names[id] ? (
            <a href={'/places/' + id}>{data.names[id]}</a>
          ) : (
            <span>{uk ? 'Недоступний заклад' : 'Unavailable venue'}</span>
          )}
          <button
            disabled={busy}
            aria-label={uk ? 'Прибрати' : 'Remove'}
            onClick={() => remove(id)}
          >
            <X />
          </button>
        </div>
      ))
    ) : (
      <small>{uk ? 'Тут поки порожньо' : 'Nothing here yet'}</small>
    );
  return (
    <section className="profile-tools pf-account">
      {status}
      <div className="pf-identity">
        <span className="pf-avatar">
          {s.avatar ? (
            <img src={artwork[s.avatar]} alt="" />
          ) : (
            (s.displayName || 'F').slice(0, 1).toUpperCase()
          )}
        </span>
        <div>
          <b>{s.displayName || (uk ? 'Мій профіль' : 'My profile')}</b>
          <small>
            {uk ? 'Обраний набір' : 'Preferred filters'} ·{' '}
            {s.preferred ?? (uk ? 'немає' : 'none')}
          </small>
        </div>
      </div>
      <details className="pf-edit">
        <summary>
          <UserRound />
          {uk ? 'Ім’я, аватар і приватність' : 'Name, avatar and privacy'}
        </summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save({
              displayName: String(
                new FormData(e.currentTarget).get('name'),
              ).trim(),
            });
          }}
        >
          <input
            name="name"
            key={s.displayName}
            defaultValue={s.displayName}
            maxLength={50}
            placeholder={uk ? 'Як вас називати?' : 'Your name'}
            aria-label={uk ? 'Ім’я' : 'Name'}
          />
          <button disabled={busy} className="secondary">
            {uk ? 'Зберегти' : 'Save'}
          </button>
        </form>
        <div className="pf-avatars">
          {(Object.keys(artwork) as (keyof typeof artwork)[]).map((kind, i) => (
            <button
              key={kind}
              type="button"
              aria-label={
                (uk
                  ? ['Кава', 'Обід', 'Десерт', 'Сніданок', 'Бургер']
                  : ['Coffee', 'Lunch', 'Dessert', 'Breakfast', 'Burger'])[i]
              }
              aria-pressed={s.avatar === kind}
              disabled={busy}
              onClick={() =>
                save({ avatar: s.avatar === kind ? undefined : kind })
              }
            >
              <img alt="" src={artwork[kind]} />
            </button>
          ))}
        </div>
        <label className="pf-toggle">
          <input
            type="checkbox"
            checked={s.history}
            disabled={busy}
            onChange={() => save({ history: !s.history })}
          />
          {uk
            ? 'Зберігати перегляди, пошуки й надіслані пропозиції'
            : 'Keep recent views, searches and suggestions'}
        </label>
        <small>
          {uk
            ? 'Вимкнення очистить історію.'
            : 'Turning this off clears your history.'}
        </small>
      </details>
      <details>
        <summary>
          <BookmarkPlus />
          {uk ? 'Мої фільтри' : 'My filters'} · {s.presets.length}
        </summary>
        <small>
          {uk
            ? 'Натисніть зірочку, щоб використовувати кухню, харчові обмеження й бюджет у швидкому пошуку.'
            : 'Star a preset to use its cuisine, dietary choices and budget in quick search.'}
        </small>
        {s.presets.map((p) => (
          <div key={p.name} className="pf-line">
            <span>
              {p.name}
              {p.filters.averageBillMaxMinor != null && (
                <small>
                  {uk ? 'До ' : 'Up to '}
                  {p.filters.averageBillMaxMinor / 100} ₴
                </small>
              )}
            </span>
            <button
              aria-label={p.name}
              disabled={busy}
              aria-pressed={s.preferred === p.name}
              onClick={() =>
                save({ preferred: s.preferred === p.name ? undefined : p.name })
              }
            >
              <Star fill={s.preferred === p.name ? 'currentColor' : 'none'} />
            </button>
          </div>
        ))}
        <a href="/explore?filters=1">
          {uk ? 'Налаштувати фільтри' : 'Manage filters'} →
        </a>
      </details>
      <Shared />
      {s.history && (
        <details>
          <summary>
            {uk ? 'Мої пропозиції' : 'My suggestions'} ·{' '}
            {s.reports?.length ?? 0}
          </summary>
          {s.reports?.length ? (
            s.reports.map((r) => (
              <small key={r.at}>
                {new Date(r.at).toLocaleDateString(uk ? 'uk-UA' : 'en-GB')} ·{' '}
                {r.id
                  ? (data.names[r.id] ?? (uk ? 'Виправлення' : 'Correction'))
                  : uk
                    ? 'Новий заклад'
                    : 'New venue'}{' '}
                · {uk ? 'Надіслано' : 'Submitted'}
              </small>
            ))
          ) : (
            <small>
              {uk ? 'Ви ще не надсилали пропозицій.' : 'No submissions yet.'}
            </small>
          )}
        </details>
      )}
      {!!s.searches?.length && s.history && (
        <details>
          <summary>{uk ? 'Нещодавні пошуки' : 'Recent searches'}</summary>
          {s.searches.map((q) => (
            <div className="pf-line" key={q}>
              <a href={'/explore?view=list#recent=' + encodeURIComponent(q)}>
                {q}
              </a>
              <button
                disabled={busy}
                aria-label={uk ? 'Прибрати' : 'Remove'}
                onClick={() =>
                  save({ searches: s.searches?.filter((v) => v !== q) })
                }
              >
                <X />
              </button>
            </div>
          ))}
        </details>
      )}
      {data.suggestions?.length > 0 && (
        <details>
          <summary>
            {uk ? 'Схожі на ваші обрані' : 'Similar to your favourites'}
          </summary>
          {data.suggestions.map((item) => (
            <a key={item.id} href={'/places/' + item.id}>
              {item.name}
            </a>
          ))}
        </details>
      )}
      {(['wanted', 'visited', 'recent'] as const).map((k, i) =>
        k === 'recent' && !s.history ? null : (
          <details key={k}>
            <summary>
              {
                (uk
                  ? ['Хочу відвідати', 'Відвідані', 'Нещодавно переглянуті']
                  : ['Want to visit', 'Visited', 'Recently viewed'])[i]
              }{' '}
              · {s[k].length}
            </summary>
            {names(s[k], (id) => save({ [k]: toggle(s[k], id) }))}
          </details>
        ),
      )}
      {s.collections.map((c, i) => (
        <details key={c.name}>
          <summary>
            {c.name} · {c.ids.length}
          </summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem(
                'label',
              ) as HTMLInputElement;
              const name = input.value.trim();
              if (
                !name ||
                s.collections.some(
                  (v, j) =>
                    i !== j && v.name.toLowerCase() === name.toLowerCase(),
                )
              ) {
                input.setCustomValidity(
                  uk ? 'Введіть унікальну назву' : 'Enter a unique name',
                );
                input.reportValidity();
                return;
              }
              void save({
                collections: s.collections.map((v, j) =>
                  i === j ? { ...v, name } : v,
                ),
              });
            }}
          >
            <input
              name="label"
              required
              defaultValue={c.name}
              maxLength={42}
              onChange={(e) => e.currentTarget.setCustomValidity('')}
              aria-label={uk ? 'Назва добірки' : 'Collection name'}
            />
            <button className="secondary" disabled={busy}>
              {uk ? 'Перейменувати' : 'Rename'}
            </button>
          </form>
          {names(c.ids, (id) =>
            save({
              collections: s.collections.map((v, j) =>
                i === j ? { ...v, ids: toggle(v.ids, id) } : v,
              ),
            }),
          )}
          <button
            disabled={busy}
            onClick={() =>
              save({ collections: s.collections.filter((_, j) => i !== j) })
            }
          >
            {uk ? 'Видалити добірку' : 'Delete collection'}
          </button>
        </details>
      ))}
      <details>
        <summary>
          <Star />
          {uk ? 'Мої відгуки' : 'My reviews'} · {data.reviews.length}
        </summary>
        {data.reviews.length ? (
          data.reviews.map((r) => (
            <a key={r.id} href={'/places/' + r.id + '#reviews-' + r.id}>
              <b>
                {data.names[r.id]} · {r.score}/5
              </b>
              <small>
                {new Date(r.updated).toLocaleDateString(uk ? 'uk-UA' : 'en-GB')}{' '}
                ·{' '}
                {uk
                  ? (
                      {
                        pending: 'На перевірці',
                        published: 'Опубліковано',
                        rejected: 'Відхилено',
                        hidden: 'Приховано',
                        appealed: 'На перегляді',
                      } as Record<string, string>
                    )[r.state]
                  : r.state}
              </small>
              <p>{r.text}</p>
              {r.reply && r.state === 'published' && (
                <small>
                  {uk ? 'Відповідь закладу' : 'Venue reply'} · {r.reply}
                </small>
              )}
              {r.photo && (
                <small>
                  {uk ? 'Відкрити фото й відгук →' : 'View photo and review →'}
                </small>
              )}
            </a>
          ))
        ) : (
          <small>{uk ? 'Відгуків ще немає' : 'No reviews yet'}</small>
        )}
      </details>
    </section>
  );
}
