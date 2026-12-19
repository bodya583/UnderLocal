import { useState, useEffect, useRef } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  RefreshCw,
  TicketCheck,
  Undo2,
  Flag,
} from 'lucide-react';
import { Brand } from './Brand';
import { guestView } from './prototype/guest';
import { useCopy } from './prototype/locale';
import {
  loyaltyRules,
  loyaltyView,
  operatorView,
  spendPoints,
  cardCode,
  reviewState,
  type Entry,
  type OperatorView,
  type LoyaltyView,
  type OperatorAction,
  type PlayerAction,
} from '@underlocal/contracts/loyalty';
import './loyalty.css';

type Cmd = PlayerAction | OperatorAction;
type Props = { place: string; label: string; owner: boolean; csrf?: string };
type Snapshot = LoyaltyView | OperatorView;
type Failure = 'access' | 'missing' | 'rate' | 'retry' | 'changed' | 'ended';
const failure = (code: string): Failure => {
  if (
    ['AUTH_REQUIRED', 'SESSION_EXPIRED', 'CSRF_REJECTED', 'FORBIDDEN'].includes(
      code,
    )
  )
    return 'access';
  if (code === 'NOT_FOUND') return 'missing';
  if (code === 'RATE_LIMITED') return 'rate';
  if (code === 'RETENTION_ENDED') return 'ended';
  if (['KEY_REUSED', 'CARD_EXISTS', 'VALIDATION'].includes(code))
    return 'changed';
  return 'retry';
};
const dateFormat = (lang: string) =>
  new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', {
    timeZone: 'Europe/Kyiv',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const dates = { uk: dateFormat('uk'), en: dateFormat('en') };
const stamp = (value: string, lang: 'uk' | 'en') =>
  dates[lang].format(new Date(value));
function useWords() {
  const { lang } = useCopy();
  const w = (ua: string, en: string) => (lang === 'uk' ? ua : en);
  const actions = {
    issue: w('Візит +1', 'Visit +1'),
    redeem: w('Списання −5', 'Redemption −5'),
    dispute: w('Запит на перевірку', 'Review requested'),
    decline: w('Запит відхилено', 'Request declined'),
    reverse: w('Операцію скасовано', 'Entry reversed'),
    leave: w('Участь завершено', 'Participation ended'),
  };
  const reasons = {
    insufficient: w('Недостатньо балів.', 'Not enough points.'),
    expired: w('Строк дії картки минув.', 'The card has expired.'),
    closed: w('Картку закрито.', 'This card is closed.'),
    alreadyHandled: w(
      'Цей запис уже опрацьовано.',
      'This entry has already been handled.',
    ),
    unavailable: w('Операції призупинено.', 'Transactions are paused.'),
  };
  const errors = {
    access: w(
      'Доступ мають лише запрошені тестові профілі. Перевірте вхід і дозвіл на цей заклад.',
      'Only invited test accounts can participate. Check your sign-in and venue access.',
    ),
    missing: w(
      'Картку або заклад не знайдено. Перевірте код і місце.',
      'Card or venue not found. Check the code and location.',
    ),
    changed: w(
      'Дані змінились. Оновіть картку.',
      'Details changed. Refresh the card.',
    ),
    retry: w(
      'Немає підтвердження від сервера. Повторіть запит, щоб звірити результат.',
      'No confirmation from the server. Retry to confirm the outcome.',
    ),
    rate: w(
      'Забагато запитів. Повторіть за хвилину.',
      'Too many requests. Try again in a minute.',
    ),
    ended: w(
      'Строк зберігання історії минув. Зверніться до організатора тесту.',
      'History retention has ended. Contact the pilot organiser.',
    ),
  };
  return { lang, w, actions, reasons, errors };
}

export default function Loyalty(props: Props) {
  const { owner, label, csrf } = props;
  const { w } = useWords();
  const [expanded, expand] = useState(false);
  return (
    <section className="loyalty">
      <button
        type="button"
        className="ly-toggle"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <TicketCheck aria-hidden="true" />
        <span>
          <b>
            {owner
              ? w('Візити й бали', 'Visits and points')
              : w('Картка візитів', 'Visit card')}
          </b>
          <small>
            {w('Тест', 'Pilot')} · {label}
          </small>
        </span>
        <ChevronDown aria-hidden="true" />
      </button>
      {expanded &&
        (csrf ? (
          <Desk {...props} csrf={csrf} />
        ) : (
          <div className="ly-body">
            <p>
              {w(
                'Тестова програма для запрошених гостей. Меню доступне всім.',
                'A pilot for invited guests. Everyone can browse the menu.',
              )}
            </p>
            <button
              type="button"
              className="ly-action"
              onClick={() => guestView('login')}
            >
              {w('Увійти в профіль', 'Sign in')}
            </button>
          </div>
        ))}
    </section>
  );
}

function Desk({ place, owner, csrf }: Props & { csrf: string }) {
  const { t } = useCopy();
  const { w, lang, errors, reasons, actions } = useWords();
  const [data, set] = useState<Snapshot>();
  const [issue, fail] = useState<Failure>();
  const [busy, wait] = useState(true);
  const [agree, accept] = useState(false);
  const [input, edit] = useState('');
  const [confirm, ask] = useState<Cmd>();
  const [copied, copy] = useState(false);
  const last = useRef<Cmd | undefined>(undefined);
  const current = useRef<AbortController | null>(null);
  const received = useRef(0);
  const panel = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLButtonElement>(null);
  const control = useRef<HTMLElement | null>(null);
  const card = data?.card;
  const code = card?.code;
  async function read(cmd?: Cmd) {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    last.current = cmd;
    wait(true);
    fail(undefined);
    ask(undefined);
    copy(false);
    const before = performance.now();
    try {
      const r = await fetch(
        '/api/' + (owner ? 'owner' : 'me') + '/loyalty/' + place,
        {
          method: cmd ? 'POST' : 'GET',
          body: cmd ? JSON.stringify(cmd) : undefined,
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          cache: 'no-store',
          credentials: 'same-origin',
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(10000),
          ]),
        },
      );
      const response = await r.json();
      if (controller.signal.aborted) return;
      if (!r.ok) {
        set(undefined);
        fail(failure(response.error?.code));
        return;
      }
      const next = (owner ? operatorView : loyaltyView).parse(response.data);
      if (next.place !== place) throw new Error('Outlet mismatch');
      received.current = before;
      set(next);
      if (next.card) edit(next.card.code);
      last.current = undefined;
    } catch {
      if (!controller.signal.aborted) {
        set(undefined);
        fail('retry');
      }
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  function refresh() {
    void read(owner && code ? { action: 'lookup', code } : undefined);
  }
  useEffect(() => {
    void read();
    function hide() {
      current.current?.abort();
      set(undefined);
      ask(undefined);
      edit('');
      wait(true);
    }
    const resume = () => {
      if (document.hidden) hide();
      else if (last.current && last.current.action !== 'lookup') {
        fail('retry');
        wait(false);
      } else void read();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      current.current?.abort();
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [csrf, place, owner]);
  useEffect(() => {
    if (!data || !card || busy || !['active', 'paused'].includes(card.state))
      return;
    const left =
      Date.parse(card.expires) -
      Date.parse(data.now) -
      (performance.now() - received.current);
    if (left <= 0) {
      refresh();
      return;
    }
    const timer = setTimeout(refresh, Math.min(left + 10, 2147483647));
    return () => clearTimeout(timer);
  }, [data, busy]);
  useEffect(() => {
    if (confirm) question.current?.focus();
  }, [confirm]);
  function prepare(cmd: Cmd) {
    control.current = document.activeElement as HTMLElement;
    ask(cmd);
  }
  function cancel() {
    ask(undefined);
    requestAnimationFrame(() => control.current?.focus());
  }
  const normalized = input.toUpperCase().replace(/\s/g, '');
  const active = card?.state === 'active';
  const pending = data && 'pending' in data ? data.pending : [];
  const logLabel = (e: Entry) => '#' + e.id.slice(0, 6).toUpperCase();
  const status = busy
    ? w('Звіряємо з сервером…', 'Checking with the server…')
    : data?.rejection
      ? w('Відхилено. ', 'Rejected. ') + reasons[data.rejection]
      : data?.result === 'duplicate'
        ? w(
            'Уже виконано. Повторного запису немає.',
            'Already completed. No duplicate entry.',
          )
        : data?.result === 'completed'
          ? w('Виконано. Баланс оновлено.', 'Done. Balance updated.')
          : '';
  const prompts = {
    issue: w(
      'Підтвердити тестовий візит і додати 1 бал?',
      'Confirm this test visit and add 1 point?',
    ),
    redeem: w('Списати 5 тестових балів?', 'Redeem 5 test points?'),
    reverse: w(
      'Скасувати цю операцію зворотним записом?',
      'Reverse this transaction with a new entry?',
    ),
    decline: w(
      'Відхилити звернення й залишити баланс без змін?',
      'Decline the request and keep the balance unchanged?',
    ),
    leave: w(
      'Закрити картку? Залишок анулюється. Історія доступна ще 30 днів.',
      'Close the card? Remaining points will be forfeited. History remains available for 30 days.',
    ),
    dispute: w(
      'Передати цю операцію представнику закладу для перевірки?',
      'Ask the venue operator to review this transaction?',
    ),
  };
  function requestFor(action: 'reverse' | 'dispute' | 'decline', e: Entry) {
    if (code) prepare({ action, code, key: crypto.randomUUID(), target: e.id });
  }
  const source =
    confirm && 'target' in confirm
      ? data?.events.find((e) => e.id === confirm.target)
      : null;
  return (
    <div
      className="ly-body"
      ref={panel}
      aria-busy={busy}
      data-has-card={!!card}
    >
      {owner && (
        <>
          <form
            className="ly-find"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && cardCode.safeParse(normalized).success)
                void read({ action: 'lookup', code: normalized });
            }}
          >
            <label>
              {w('Код картки гостя', 'Guest card code')}
              <input
                autoComplete="off"
                spellCheck={false}
                value={input}
                maxLength={16}
                disabled={busy || !!confirm}
                onChange={(e) => {
                  edit(e.target.value);
                  set(undefined);
                  fail(undefined);
                }}
              />
            </label>
            <button
              type="submit"
              className="ly-action"
              disabled={
                busy || !!confirm || !cardCode.safeParse(normalized).success
              }
            >
              {w('Знайти', 'Look up')}
            </button>
          </form>
          {!!pending.length && (
            <div className="ly-pending">
              <b>{w('Очікують перевірки', 'Awaiting review')}</b>
              {pending.map((c) => (
                <button
                  key={c}
                  className="ly-text"
                  disabled={!!confirm || busy}
                  onClick={() => void read({ action: 'lookup', code: c })}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div
        role="status"
        aria-live="polite"
        className="ly-status"
        data-error={!!data?.rejection}
      >
        {status}
      </div>
      {issue && (
        <div className="ly-note" role="alert">
          <p>{errors[issue]}</p>
          <button
            className="ly-text"
            onClick={() =>
              void read(
                issue === 'retry' || issue === 'rate'
                  ? last.current
                  : undefined,
              )
            }
          >
            <RefreshCw />
            {t.retry}
          </button>
        </div>
      )}
      {data && !owner && !card && (
        <>
          <b>{w('Один візит — один бал', 'One visit, one point')}</b>
          <p>
            {w(
              'Представник цього закладу підтверджує візит і може списати 5 балів. Бали діють 30 днів від вступу, не мають грошової вартості й не дають знижки.',
              'The operator at this location confirms visits and can redeem 5 points. Points expire 30 days after joining. They have no cash value and give no discount.',
            )}
          </p>
          <p>
            {w(
              'Перевірку операції можна попросити до завершення участі. Вихід анулює бали. Історія доступна ще 30 днів, після цього її видаляє організатор.',
              'Request a review before participation ends. Leaving forfeits points. History remains available for another 30 days before the organiser removes it.',
            )}
          </p>
          <label className="ly-agree">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => accept(e.target.checked)}
            />
            {w(
              'Приймаю умови лише цього закладу',
              'I accept the terms for this location only',
            )}{' '}
            · {loyaltyRules}
          </label>
          <button
            className="ly-action ly-join"
            disabled={!agree || busy}
            onClick={() =>
              void read({
                action: 'join',
                key: crypto.randomUUID(),
                rules: loyaltyRules,
                consent: true,
              })
            }
          >
            {w('Відкрити картку', 'Join pilot')}
          </button>
        </>
      )}
      {owner && data && !card && (
        <p>
          {w(
            'Введіть 12 символів із картки гостя. Тільки для тестових візитів.',
            'Enter the 12 characters on the guest card. Test visits only.',
          )}
        </p>
      )}
      {data && card && (
        <>
          <div className="ly-ticket">
            <div>
              <span>{w('Баланс', 'Balance')}</span>
              <strong>{card.balance}</strong>
            </div>
            <div className="ly-stamps" aria-hidden="true">
              {Array.from({ length: spendPoints }, (_, i) => (
                <i key={i} data-filled={i < card.balance}>
                  {i < card.balance ? <Brand variant="mark" /> : i + 1}
                </i>
              ))}
            </div>
            <div className="ly-cut">
              <span>{w('Код картки', 'Card code')}</span>
              <button
                className="ly-code"
                aria-label={
                  (copied
                    ? w('Скопійовано', 'Copied')
                    : w('Скопіювати код картки', 'Copy card code')) +
                  ' ' +
                  card.code
                }
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(card.code);
                    copy(true);
                  } catch {
                    const label =
                      panel.current?.querySelector('.ly-code strong');
                    if (label) window.getSelection()?.selectAllChildren(label);
                  }
                }}
              >
                <strong>{card.code}</strong>
                {copied ? <Check /> : <Copy />}
              </button>
            </div>
          </div>
          <div className="ly-when">
            <strong>
              {active
                ? card.balance >= spendPoints
                  ? w('Можна списати 5 балів', 'Ready to redeem 5 points')
                  : w('Зібрано балів', 'Points collected') +
                    ' · ' +
                    card.balance +
                    ' / ' +
                    spendPoints
                : card.state === 'closed'
                  ? reasons.closed
                  : card.state === 'expired'
                    ? reasons.expired
                    : reasons.unavailable}
            </strong>
            {card.state !== 'closed' && (
              <span>
                {card.state === 'expired'
                  ? w('Завершено ', 'Expired ')
                  : w('Діє до ', 'Expires ')}
                {stamp(card.expires, lang)} · {w('Київ', 'Kyiv')}
              </span>
            )}
          </div>
          {owner && active && (
            <div className="ly-buttons">
              <button
                className="ly-action ly-issue"
                disabled={busy || !!confirm}
                onClick={() =>
                  prepare({
                    action: 'issue',
                    code: card.code,
                    key: crypto.randomUUID(),
                  })
                }
              >
                {w('Додати 1 бал', 'Add 1 point')}
              </button>
              <button
                className="ly-light ly-redeem"
                disabled={busy || !!confirm || card.balance < spendPoints}
                onClick={() =>
                  prepare({
                    action: 'redeem',
                    code: card.code,
                    key: crypto.randomUUID(),
                  })
                }
              >
                {w('Списати 5', 'Redeem 5')}
              </button>
            </div>
          )}
        </>
      )}
      {data && (owner || card) && (
        <button
          className="ly-text ly-refresh"
          disabled={busy || !!confirm}
          onClick={refresh}
        >
          <RefreshCw />
          {w('Оновити', 'Refresh')}
        </button>
      )}
      {confirm && confirm.action !== 'join' && confirm.action !== 'lookup' && (
        <div
          className="ly-note"
          role="group"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              cancel();
            }
          }}
        >
          <b>{prompts[confirm.action]}</b>
          {source && (
            <p>
              {actions[source.action]} · {stamp(source.at, lang)} ·{' '}
              {logLabel(source)}
            </p>
          )}
          <div className="ly-buttons">
            <button className="ly-light" ref={question} onClick={cancel}>
              {w('Назад', 'Back')}
            </button>
            <button
              className="ly-action ly-confirm"
              onClick={() => void read(confirm)}
            >
              {w('Підтвердити', 'Confirm')}
            </button>
          </div>
        </div>
      )}
      {data && card && (
        <>
          <div className="ly-log">
            <b>
              {owner
                ? w('Журнал оператора', 'Operator log')
                : w('Мої операції', 'My activity')}
            </b>
            {data.events
              .slice()
              .reverse()
              .map((e) => {
                const state = reviewState(data.events, e.id);
                const original = e.target
                  ? data.events.find((row) => row.id === e.target)
                  : null;
                const eligible =
                  active &&
                  !e.rejection &&
                  (e.action === 'issue' || e.action === 'redeem');
                return (
                  <div key={e.id} className="ly-row">
                    <div>
                      <b>
                        {e.rejection
                          ? w('Відхилено', 'Rejected') +
                            ' · ' +
                            (e.action === 'reverse'
                              ? w('Скасування', 'Reversal')
                              : e.action === 'decline'
                                ? w('Розгляд', 'Review')
                                : actions[e.action])
                          : actions[e.action]}
                        {e.action === 'reverse' && !e.rejection
                          ? ' · ' + (e.delta > 0 ? '+' : '') + e.delta
                          : ''}
                      </b>
                      <small>
                        {stamp(e.at, lang)} · {logLabel(e)}
                        {owner && 'mine' in e
                          ? ' · ' +
                            (e.mine === null
                              ? w('Гість', 'Guest')
                              : e.mine
                                ? w('Ви', 'You')
                                : w('Інший представник', 'Another operator'))
                          : ''}
                      </small>
                      {original && (
                        <small>
                          {actions[original.action]} · {logLabel(original)}
                        </small>
                      )}
                      {e.rejection ? (
                        <small>{reasons[e.rejection]}</small>
                      ) : (
                        state !== 'clear' && (
                          <small>
                            {state === 'pending'
                              ? card.state === 'expired' ||
                                card.state === 'closed'
                                ? w(
                                    'Перевірку закрито разом із карткою',
                                    'Review closed with card',
                                  )
                                : w('На перевірці', 'Under review')
                              : state === 'reversed'
                                ? w('Скасовано', 'Reversed')
                                : w('Звернення відхилено', 'Review declined')}
                          </small>
                        )
                      )}
                    </div>
                    {eligible && owner && state !== 'reversed' && (
                      <div className="ly-controls">
                        <button
                          className="ly-text ly-reverse"
                          disabled={busy || !!confirm}
                          onClick={() => requestFor('reverse', e)}
                        >
                          <Undo2 />
                          {w('Скасувати операцію', 'Reverse')}
                        </button>
                        {state === 'pending' && (
                          <button
                            className="ly-text ly-decline"
                            disabled={busy || !!confirm}
                            onClick={() => requestFor('decline', e)}
                          >
                            {w('Відхилити запит', 'Decline request')}
                          </button>
                        )}
                      </div>
                    )}
                    {eligible && !owner && state === 'clear' && (
                      <button
                        className="ly-text ly-dispute"
                        disabled={busy || !!confirm}
                        onClick={() => requestFor('dispute', e)}
                      >
                        <Flag />
                        {w('Оскаржити', 'Dispute')}
                      </button>
                    )}
                  </div>
                );
              })}
            <small>
              {w('Вступ', 'Joined')} · {stamp(card.joined, lang)} · {card.rules}
            </small>
          </div>
          {!owner && (active || card.state === 'paused') && (
            <button
              className="ly-text ly-leave"
              disabled={busy || !!confirm}
              onClick={() =>
                prepare({
                  action: 'leave',
                  code: card.code,
                  key: crypto.randomUUID(),
                })
              }
            >
              {w('Завершити участь', 'Leave program')}
            </button>
          )}
        </>
      )}
    </div>
  );
}
