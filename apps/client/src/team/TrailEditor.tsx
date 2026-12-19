import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Eye,
  RotateCw,
} from 'lucide-react';
import {
  trailDesk,
  trailThemes,
  menuState,
  maxStops,
  type TrailChange,
  type TrailDesk,
  type TrailDraft,
  type TrailTheme,
  type Text,
} from '@underlocal/contracts/fynway';
import { useCopy } from '../prototype/locale';
import { trailTitle } from '../trails';
import { request, type Session, type Issue } from './request';
import { useWords } from './fields';
import './trailEditor.css';

const initial: TrailDraft = { theme: 'pause', orderedPlaceIds: [] };
export default function TrailEditor({
  session,
  mark,
}: {
  session: Session;
  mark: (dirty: boolean) => void;
}) {
  const w = useWords();
  const { lang, t } = useCopy();
  const [desk, setDesk] = useState<TrailDesk>();
  const [active, choose] = useState('');
  const [draft, edit] = useState(initial);
  const [changed, dirty] = useState(false);
  const [reviewed, review] = useState(false);
  const [pick, setPick] = useState('');
  const [busy, wait] = useState(true);
  const [failure, error] = useState('');
  const [notice, notify] = useState('');
  const serial = useRef(0);
  const list = desk?.records ?? [];
  const record = list.find((r) => r.id === active);
  const items = desk?.options ?? [];
  const ids = draft.orderedPlaceIds;
  const choices = items.filter((s) => !ids.includes(s.id));
  const stops = ids.map((id) => items.find((s) => s.id === id));
  const enough = ids.length >= 2 && stops.every(Boolean);
  const copy = trailThemes[draft.theme];
  const pending = w('Відкинути незбережені зміни?', 'Discard unsaved changes?');
  const txt = (v: Text) =>
    v.lang === lang ? v.original : (v.translation ?? v.original);
  const state = {
    draft: w('Чернетка', 'Draft'),
    published: w('Опубліковано', 'Published'),
    partial: w('Є недоступні зупинки', 'Stops unavailable'),
    withdrawn: w('Приховано до перевірки', 'Hidden until reviewed'),
  };
  function select(row?: TrailDesk['records'][number]) {
    choose(row?.id ?? '');
    edit(row?.draft ?? initial);
    mark(false);
    dirty(false);
    review(false);
    setPick('');
    notify('');
    error('');
  }
  function change(d: TrailDraft) {
    edit(d);
    dirty(true);
    mark(true);
    review(false);
    setPick('');
    notify('');
    error('');
  }
  function move(i: number, delta: number) {
    const next = [...ids];
    next.splice(i, 1);
    if (delta) next.splice(i + delta, 0, ids[i]);
    change({ ...draft, orderedPlaceIds: next });
  }
  async function send(action?: TrailChange) {
    const run = ++serial.current;
    wait(true);
    error('');
    notify('');
    review(false);
    try {
      const response = await request<TrailDesk>('trails', session, action);
      if (run !== serial.current) return;
      const next = trailDesk.parse(response.data);
      setDesk(next);
      const target = next.savedId ?? (desk ? active : next.records[0]?.id);
      select(next.records.find((r) => r.id === target));
      if (action)
        notify(
          action.action === 'publish'
            ? w('Маршрут опубліковано.', 'Trail published.')
            : action.action === 'unpublish'
              ? w('Маршрут знято з публікації.', 'Trail unpublished.')
              : w(
                  'Чернетку збережено. Перевірте зупинки перед публікацією.',
                  'Draft saved. Review the stops before publishing.',
                ),
        );
    } catch (e) {
      if (run !== serial.current) return;
      const issue = e as Issue;
      error(
        [
          'SESSION_EXPIRED',
          'AUTH_REQUIRED',
          'CSRF_REJECTED',
          'FORBIDDEN',
        ].includes(issue.code)
          ? 'session'
          : issue.code === 'VERSION_CONFLICT' || issue.code === 'VALIDATION'
            ? 'update'
            : 'network',
      );
    } finally {
      if (run === serial.current) wait(false);
    }
  }
  useEffect(() => {
    void send();
    return () => {
      serial.current++;
    };
  }, []);
  const refresh = () => {
    if (!changed || confirm(pending)) void send();
  };
  const save = () =>
    void send(
      record
        ? { action: 'save', id: active, expectedVersion: record.version, draft }
        : { action: 'create', draft },
    );
  const canPreview = !!record && !changed;
  const target = { id: active, expectedVersion: record?.version ?? 0 };
  const preview = w('Перед публікацією', 'Publication preview');
  const saveText = w('Зберегти чернетку', 'Save draft');
  return (
    <section className="trail-editor" aria-busy={busy}>
      <a href="/team/places">
        <ArrowLeft />
        {w('Заклади', 'Places')}
      </a>
      <h1>{trailTitle[lang]}</h1>
      {notice && (
        <p className="trail-success" role="status">
          {notice}
        </p>
      )}
      {failure && (
        <div role="alert">
          {failure === 'session' ? (
            <a href="/team/login">{w('Увійдіть знову', 'Sign in again')}</a>
          ) : failure === 'update' ? (
            w(
              'Маршрут або заклади змінилися. Оновіть список та звірте зупинки.',
              'The trail or venues changed. Refresh and check the stops.',
            )
          ) : (
            w(
              'Не вдалося звірити дані. Перевірте з’єднання.',
              'Could not check the data. Check your connection.',
            )
          )}
          {failure !== 'session' && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={refresh}
            >
              <RotateCw />
              {w('Оновити', 'Refresh')}
            </button>
          )}
        </div>
      )}
      {busy && !desk && <p role="status">{t.loading}</p>}
      {desk && (
        <fieldset disabled={busy}>
          <div className="trail-edit-switch">
            <label>
              {w('Маршрут', 'Trail')}
              <select
                aria-label={w('Маршрут', 'Trail')}
                value={active}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!changed || confirm(pending))
                    select(list.find((r) => r.id === id));
                }}
              >
                <option value="">{w('Новий маршрут', 'New trail')}</option>
                {list.map((r, i) => (
                  <option value={r.id} key={r.id}>
                    {i + 1}. {trailThemes[r.draft.theme].title[lang]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="secondary"
              onClick={refresh}
              aria-label={w('Оновити', 'Refresh')}
              title={w('Оновити', 'Refresh')}
            >
              <RotateCw />
              <span>{w('Оновити', 'Refresh')}</span>
            </button>
          </div>
          {record && (
            <p className="trail-state" role="status">
              {state[record.live]}
              {changed
                ? w(' · Є незбережені зміни', ' · Unsaved changes')
                : record.pending
                  ? w(' · Є неопубліковані зміни', ' · Unpublished changes')
                  : ''}
            </p>
          )}
          <div className="trail-work">
            <article>
              <h2>{w('Порядок зупинок', 'Stop order')}</h2>
              <label>
                {w('Тема добірки', 'Selection theme')}
                <select
                  className="trail-theme"
                  value={draft.theme}
                  onChange={(e) =>
                    change({ ...draft, theme: e.target.value as TrailTheme })
                  }
                >
                  {(Object.keys(trailThemes) as TrailTheme[]).map((k) => (
                    <option key={k} value={k}>
                      {trailThemes[k].title[lang]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="trail-add">
                <label>
                  {w('Заклад у Житомирі', 'Place in Zhytomyr')}
                  <select
                    disabled={!choices.length || ids.length >= maxStops}
                    value={pick}
                    onChange={(e) => setPick(e.target.value)}
                  >
                    <option value="">
                      {choices.length
                        ? w('Оберіть заклад', 'Select a place')
                        : w(
                            'Немає інших доступних місць',
                            'No more places available',
                          )}
                    </option>
                    {choices.map((s) => (
                      <option value={s.id} key={s.id}>
                        {txt(s.name)} · {txt(s.address)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="secondary"
                  aria-label={w('Додати зупинку', 'Add stop')}
                  disabled={!pick || ids.length >= maxStops}
                  onClick={() =>
                    change({ ...draft, orderedPlaceIds: [...ids, pick] })
                  }
                >
                  <Plus />
                </button>
              </div>
              <ol>
                {stops.map((s, i) => {
                  const name = s
                    ? txt(s.name)
                    : w('Зупинка недоступна', 'Stop unavailable');
                  return (
                    <li key={ids[i]}>
                      <span>
                        {i + 1}. {name}
                      </span>
                      <button
                        aria-label={w('Вище', 'Move up') + ' · ' + name}
                        disabled={!i}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        aria-label={w('Нижче', 'Move down') + ' · ' + name}
                        disabled={i === ids.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown />
                      </button>
                      <button
                        aria-label={w('Прибрати', 'Remove') + ' · ' + name}
                        onClick={() => move(i, 0)}
                      >
                        <Trash2 />
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p>
                {w(
                  'Для публікації потрібно від 2 до 8 різних місць. Доступні лише заклади з актуальною перевіркою профілю.',
                  'Publish with 2 to 8 distinct stops. Only recently checked places are available.',
                )}
              </p>
              <button
                className="primary trail-save"
                type="button"
                disabled={!changed || !ids.length}
                onClick={save}
              >
                {saveText}
              </button>
            </article>
            <article className="trail-review">
              <h2>
                <Eye />
                {preview}
              </h2>
              <h3>{copy.title[lang]}</h3>
              <p>{copy.description[lang]}</p>
              <ol>
                {stops.map((s, i) => (
                  <li key={ids[i]}>
                    {i + 1}.{' '}
                    {s ? (
                      <span>
                        {txt(s.name)}
                        <small>
                          {txt(s.address)} ·{' '}
                          {
                            {
                              current: t.menu,
                              none: w('Без меню', 'No menu'),
                              stale: w('Уточніть меню', 'Check menu'),
                            }[menuState(s, Date.now())]
                          }
                        </small>
                      </span>
                    ) : (
                      <strong>
                        {w(
                          'Недоступна. Приберіть або замініть.',
                          'Unavailable. Remove or replace.',
                        )}
                      </strong>
                    )}
                  </li>
                ))}
              </ol>
              <p>
                {!enough
                  ? w(
                      'Потрібні щонайменше дві зупинки. Усі мають бути доступні.',
                      'At least two stops required. All must be available.',
                    )
                  : !canPreview
                    ? w('Спочатку збережіть зміни.', 'Save changes first.')
                    : w(
                        'Перевірте порядок, адреси й відповідність темі.',
                        'Check order, addresses and theme.',
                      )}
              </p>
              <label className="trail-approval">
                <input
                  type="checkbox"
                  disabled={!canPreview || !enough || !!failure}
                  checked={reviewed}
                  onChange={(e) => review(e.target.checked)}
                />
                {w(
                  'Добірку перевірено. Є дозвіл на текст і публікацію в тестовому каталозі.',
                  'Selection reviewed. I have permission to use the copy and publish in the test catalogue.',
                )}
              </label>
              <button
                className="primary trail-publish"
                disabled={!canPreview || !reviewed || !enough || !!failure}
                onClick={() =>
                  void send({
                    action: 'publish',
                    ...target,
                    reviewed: true,
                    stamps: stops.map((s) => s!.stamp),
                  })
                }
              >
                {w('Опублікувати', 'Publish')}
              </button>
              {record && record.live !== 'draft' && (
                <button
                  className="secondary trail-unpublish"
                  disabled={changed}
                  onClick={() => void send({ action: 'unpublish', ...target })}
                >
                  {w('Зняти з публікації', 'Unpublish')}
                </button>
              )}
            </article>
          </div>
        </fieldset>
      )}
    </section>
  );
}
