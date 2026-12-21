import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Inbox as Tray,
  RefreshCw,
  FilePenLine,
  Link2,
  X,
  Check,
  MapPin,
  ArrowUpRight,
} from 'lucide-react';
import type {
  Decision,
  Candidate,
  Ticket,
} from '@underlocal/contracts/suggestions';
import { label } from '../Suggestions';
import { useCopy } from '../prototype/locale';
import { request, type Session, type Issue } from './request';
import { useWords } from './fields';
import './inbox.css';
const editor = '/team/places';
type Result = { status: Decision['action']; resultId: string | null };
function title(r: Ticket) {
  return r.body.kind === 'new' ? r.body.name : r.placeName;
}
export function Inbox({ session }: { session: Session }) {
  const { lang, t } = useCopy(),
    w = useWords();
  const [closed, history] = useState(false);
  const [page, go] = useState(1);
  const [attempt, refresh] = useState(0);
  const [rows, set] = useState<Ticket[]>([]);
  const [more, canGo] = useState(false);
  const [active, choose] = useState('');
  const [busy, wait] = useState(true);
  const [saving, save] = useState(false);
  const [message, notify] = useState('');
  const [done, result] = useState<Result>();
  const detail = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const current = rows.find((r) => r.id === active) ?? rows[0];
  const outcome = {
    merge: w('Долучено до картки', 'Linked to place'),
    draft: w('Чернетку збережено', 'Draft saved'),
    reject: w('Відхилено', 'Rejected'),
  };
  function error(e: unknown) {
    const code = (e as Issue).code;
    if (
      [
        'AUTH_REQUIRED',
        'SESSION_EXPIRED',
        'FORBIDDEN',
        'CSRF_REJECTED',
      ].includes(code)
    ) {
      set([]);
      location.replace('/team/login');
      return;
    }
    notify(
      code === 'VERSION_CONFLICT'
        ? w(
            'Стан змінився або схожий заклад уже існує. Оновіть чергу та звірте картки.',
            'The record changed or a similar place already exists. Refresh and compare.',
          )
        : code === 'RATE_LIMITED'
          ? w(
              'Забагато дій. Спробуйте за хвилину.',
              'Too many actions. Try again in a minute.',
            )
          : w(
              'Немає підтвердження. Оновіть чергу й перевірте стан звернення.',
              'No confirmation. Refresh the inbox to check the status.',
            ),
    );
  }
  useEffect(() => {
    let ignore = false;
    wait(true);
    set([]);
    notify('');
    void request<Ticket[]>(
      'suggestions?status=' + (closed ? 'closed' : 'pending') + '&page=' + page,
    )
      .then((r) => {
        if (ignore) return;
        if (!r.data.length && page > 1) {
          go(page - 1);
          return;
        }
        set(r.data);
        canGo(!!r.meta?.hasMore);
      })
      .catch((e) => {
        if (!ignore) error(e);
      })
      .finally(() => {
        if (!ignore) wait(false);
      });
    return () => {
      ignore = true;
    };
  }, [closed, page, attempt]);
  useEffect(() => {
    if (message || done) notice.current?.focus();
  }, [message, done]);
  async function act(t: Ticket, d: Decision) {
    if (saving) return;
    save(true);
    notify('');
    result(undefined);
    try {
      const { data } = await request<Result>(
        'suggestions/' + t.id + '/review',
        session,
        d,
      );
      result(data);
      refresh((n) => n + 1);
    } catch (e) {
      error(e);
    } finally {
      save(false);
    }
  }
  return (
    <div className="inbox">
      <a className="return" href={editor}>
        <ArrowLeft />
        {w('Усі заклади', 'All places')}
      </a>
      <div className="team-title">
        <h1>{w('Звернення гостей', 'Guest reports')}</h1>
        <button
          className="secondary"
          disabled={busy || saving}
          onClick={() => {
            result(undefined);
            refresh((n) => n + 1);
          }}
        >
          <RefreshCw />
          {w('Оновити', 'Refresh')}
        </button>
      </div>
      <div className="queue-tabs">
        {[false, true].map((v) => (
          <button
            key={+v}
            aria-pressed={closed === v}
            disabled={saving}
            onClick={() => {
              if (closed !== v) {
                history(v);
                go(1);
                choose('');
                result(undefined);
              }
            }}
          >
            {v ? w('Опрацьовані', 'Reviewed') : w('На перевірці', 'Pending')}
          </button>
        ))}
      </div>
      {message ? (
        <div className="queue-error" ref={notice} tabIndex={-1} role="alert">
          {message}
        </div>
      ) : (
        done && (
          <div className="queue-done" ref={notice} tabIndex={-1} role="status">
            <Check />
            {outcome[done.status]}
            {done.resultId && (
              <a href={editor + '/' + done.resultId}>
                {w('До редактора', 'Open editor')}
                <ArrowRight />
              </a>
            )}
          </div>
        )
      )}
      {busy ? (
        <p role="status">{w('Завантажуємо звернення…', 'Loading reports…')}</p>
      ) : !rows.length ? (
        !message && (
          <div className="queue-empty">
            <Tray />
            <h2>
              {closed
                ? w(
                    'Тут будуть рішення команди',
                    'Reviewed reports will appear here',
                  )
                : w('Усі звернення опрацьовано', 'All caught up')}
            </h2>
            <p>
              {w(
                'Звернення гостей доступні протягом 30 днів.',
                'Guest reports are available for 30 days.',
              )}
            </p>
          </div>
        )
      ) : (
        <div className="queue-layout">
          <div className="queue-list">
            {rows.map((r) => (
              <button
                key={r.id}
                aria-pressed={r === current}
                disabled={saving}
                onClick={() => {
                  choose(r.id);
                  notify('');
                  result(undefined);
                  requestAnimationFrame(() => detail.current?.focus());
                }}
              >
                <span>
                  <small>{label(r.body.field, lang)}</small>
                  <b>{title(r)}</b>
                </span>
                <ChevronRight />
              </button>
            ))}
            {(page > 1 || more) && (
              <div className="queue-tabs">
                <button
                  disabled={saving || page === 1}
                  onClick={() => go(page - 1)}
                >
                  {t.back}
                </button>
                <span>{page}</span>
                <button disabled={saving || !more} onClick={() => go(page + 1)}>
                  {w('Далі', 'Next')}
                </button>
              </div>
            )}
          </div>
          <div ref={detail} tabIndex={-1}>
            {current && (
              <Case
                key={current.id}
                ticket={current}
                outcome={outcome}
                saving={saving}
                act={act}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
type Reason = NonNullable<Ticket['reason']>;
function Case({
  ticket: r,
  saving,
  act,
  outcome,
}: {
  ticket: Ticket;
  saving: boolean;
  act: (t: Ticket, d: Decision) => Promise<void>;
  outcome: Record<Decision['action'], string>;
}) {
  const w = useWords(),
    { date, price, t, lang } = useCopy();
  const s = r.body;
  const [mode, select] = useState<Decision['action']>();
  const [reason, reasonFor] = useState<Reason>('unverifiable');
  const reasons = {
    unrelated: w('Не стосується закладу харчування', 'Unrelated business'),
    unverifiable: w('Не вдалося підтвердити', 'Could not verify'),
    obsolete: w('Дані застаріли', 'Outdated information'),
    duplicate: w('Повторне звернення', 'Duplicate report'),
  };
  const [query, search] = useState(title(r) ?? '');
  const [matches, found] = useState<Candidate[]>();
  const [target, pick] = useState<Candidate>();
  const [queryError, fail] = useState(false);
  const compare =
    r.status === 'pending' && (mode === 'merge' || s.kind === 'new');
  useEffect(() => {
    if (!compare) return;
    let ignore = false;
    found(undefined);
    fail(false);
    const timer = setTimeout(() => {
      void request<Candidate[]>(
        'suggestions/places?q=' + encodeURIComponent(query),
      )
        .then((v) => {
          if (!ignore) found(v.data);
        })
        .catch(() => {
          if (!ignore) fail(true);
        });
    }, 220);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [compare, query]);
  const changed = s.kind === 'correction' && r.currentRevision !== s.revisionId;
  const priced = s.field === 'price';
  const draft =
    s.kind === 'new' ||
    (priced &&
      s.priceMinor !== null &&
      s.priceMinor !== r.price &&
      !changed &&
      !r.hasDraft);
  const actions = {
    draft: w('Створити чернетку', 'Create draft'),
    merge: w('Долучити до картки', 'Link to place'),
    reject: w('Відхилити', 'Reject'),
  };
  const expectedVersion = r.version;
  const amount = (p: number | null) => (p === null ? t.noPrice : price(p));
  return (
    <article className="queue-case">
      <div className="case-meta">
        <span>{label(s.field, lang)}</span>
        <time>{date(r.createdAt)}</time>
      </div>
      <div>
        <h2>{title(r)}</h2>
        <p className="case-address">
          <MapPin size={16} />
          {s.kind === 'new' ? s.address : r.address}
        </p>
      </div>
      {s.kind === 'correction' && (
        <a
          className="case-link"
          href={editor + '/' + s.placeId}
          target="_blank"
          rel="noreferrer"
        >
          {w('Звірити з карткою', 'Compare with place')}
          <ArrowUpRight size={16} />
        </a>
      )}
      {priced && (
        <div className="case-price">
          <b>{r.itemName}</b>
          <div>
            <span>
              {w('Було в меню', 'Reported menu')}
              <strong>{amount(r.price)}</strong>
            </span>
            <ArrowRight />
            <span>
              {w('Гість пропонує', 'Guest estimate')}
              <strong>
                {s.priceMinor === null ? '—' : price(s.priceMinor)}
              </strong>
            </span>
          </div>
        </div>
      )}
      {s.note && <blockquote>{s.note}</blockquote>}
      {r.status !== 'pending' ? (
        <div className="case-decision">
          <b>{outcome[r.status]}</b>
          {r.reason && <p>{reasons[r.reason]}</p>}
          {r.resultId && (
            <a href={editor + '/' + r.resultId}>
              {w('До редактора', 'Open editor')}
              <ArrowRight />
            </a>
          )}
        </div>
      ) : (
        <>
          {changed ? (
            <p className="case-attention">
              {!r.currentRevision
                ? w(
                    'Заклад більше не опубліковано.',
                    'Place no longer published.',
                  )
                : priced && !r.currentItem
                  ? w('Страви вже немає в меню.', 'Item no longer on the menu.')
                  : w('Заклад оновив дані.', 'The published version changed.')}
              {priced &&
                r.currentItem &&
                ' ' + r.currentItem + ' · ' + amount(r.currentPrice)}
            </p>
          ) : (
            priced &&
            r.hasDraft && (
              <p className="case-attention">
                {w(
                  'В редакторі є незавершені зміни. Перевірте їх вручну.',
                  'Pending edits exist. Review them in the editor.',
                )}
              </p>
            )
          )}
          <p>
            {w(
              'Дані від гостя не перевірено. Рішення тут не змінює публічну картку.',
              'Unverified guest information. These actions leave the public listing unchanged.',
            )}
          </p>
          {compare && (
            <div className="case-match">
              <label>
                {w('Зіставити з каталогом', 'Compare with catalogue')}
                <input
                  type="search"
                  value={query}
                  maxLength={140}
                  onChange={(e) => {
                    search(e.target.value);
                    pick(undefined);
                    found(undefined);
                  }}
                />
              </label>
              {queryError ? (
                <p role="alert">{t.apiIssue}</p>
              ) : !matches ? (
                <p role="status">{w('Шукаємо…', 'Searching…')}</p>
              ) : !matches.length ? (
                <p>
                  {w(
                    'Збігів немає. Спробуйте частину назви.',
                    'No matches. Try part of a name.',
                  )}
                </p>
              ) : (
                matches.map((m) => (
                  <button
                    key={m.id}
                    disabled={saving}
                    aria-pressed={target?.id === m.id}
                    onClick={() => {
                      pick(m);
                      select('merge');
                    }}
                  >
                    <span>
                      <b>{m.name}</b>
                      <small>
                        {m.address} ·{' '}
                        {m.published
                          ? w('На карті', 'Published')
                          : w('Не опубліковано', 'Unpublished')}
                      </small>
                    </span>
                    {m.id === target?.id && <Check />}
                  </button>
                ))
              )}
            </div>
          )}
          <div className="case-actions">
            {draft && (
              <button
                disabled={saving || (s.kind === 'new' && !matches)}
                aria-pressed={mode === 'draft'}
                onClick={() => select('draft')}
              >
                <FilePenLine />
                {actions.draft}
              </button>
            )}
            <button
              disabled={saving}
              aria-pressed={mode === 'merge'}
              onClick={() => select('merge')}
            >
              <Link2 />
              {actions.merge}
            </button>
            <button
              disabled={saving}
              aria-pressed={mode === 'reject'}
              onClick={() => select('reject')}
            >
              <X />
              {actions.reject}
            </button>
          </div>
          {mode && (
            <div className="case-decision">
              {mode === 'reject' ? (
                <label>
                  {w('Причина відмови', 'Reason for rejection')}
                  <select
                    value={reason}
                    onChange={(e) => reasonFor(e.target.value as Reason)}
                  >
                    {(Object.keys(reasons) as Reason[]).map((k) => (
                      <option key={k} value={k}>
                        {reasons[k]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : mode === 'merge' ? (
                <p>
                  {target
                    ? w(
                        'Звернення буде пов’язано з карткою. Перевірте зміни в редакторі.',
                        'Links the report to this record. Review edits separately.',
                      ) +
                      ' ' +
                      target.name
                    : w('Оберіть картку вище.', 'Select a listing above.')}
                </p>
              ) : (
                <p>
                  {s.kind === 'new'
                    ? w(
                        'Перевірте, чи немає дубліката. У чернетку перенесемо назву й адресу.',
                        'Check for duplicates. The draft will contain the name and address.',
                      )
                    : w(
                        'Оновимо ціну в чернетці. Перед публікацією потрібно перевірити меню.',
                        'Updates the draft price. Check the menu before publishing.',
                      )}
                </p>
              )}
              <button
                className="primary"
                disabled={
                  saving ||
                  (mode === 'merge' && (!target || !matches)) ||
                  (mode === 'draft' && s.kind === 'new' && !matches)
                }
                onClick={() => {
                  if (mode === 'draft')
                    void act(r, {
                      action: mode,
                      expectedVersion,
                      targetVersion: r.placeVersion ?? undefined,
                    });
                  if (mode === 'merge' && target)
                    void act(r, {
                      action: mode,
                      expectedVersion,
                      targetId: target.id,
                      targetVersion: target.version,
                    });
                  if (mode === 'reject')
                    void act(r, { action: mode, expectedVersion, reason });
                }}
              >
                {saving
                  ? w('Зберігаємо…', 'Saving…')
                  : w('Підтвердити', 'Confirm') + ' · ' + actions[mode]}
              </button>
            </div>
          )}
        </>
      )}
    </article>
  );
}
