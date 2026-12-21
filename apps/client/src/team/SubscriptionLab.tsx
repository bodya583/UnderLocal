import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  FlaskConical,
  LockKeyhole,
  Check,
  Timer,
  ArrowRight,
} from 'lucide-react';
import {
  simulationReading,
  type SimulationCommand,
  type SimulationReading,
} from '@underlocal/contracts/subscription';
import { adCopy } from '../promotion';
import { useCopy } from '../prototype/locale';
import { useWords } from './fields';
import { request, type Session, type Issue } from './request';
import './subscriptionLab.css';

const endpoint = 'subscription-simulator';
type Snapshot = { data: SimulationReading; deadline: number | null };
type Action = SimulationCommand['action'];

function useSimulation(session: Session) {
  const [snapshot, set] = useState<Snapshot>();
  const [busy, wait] = useState(true);
  const [error, fail] = useState('');
  const generation = useRef(0);
  const writing = useRef(false);
  const retryExpiry = useRef<number | undefined>(undefined);
  const load = useCallback(
    async (cmd?: SimulationCommand, background = false) => {
      if (writing.current) return;
      window.clearTimeout(retryExpiry.current);
      const ticket = ++generation.current;
      if (cmd) writing.current = true;
      if (!background) {
        wait(true);
        fail('');
      }
      const started = performance.now();
      try {
        const { data } = await request<unknown>(endpoint, session, cmd);
        if (ticket !== generation.current) return;
        const reading = simulationReading.parse(data);
        const { period, serverNow } = reading;
        const open =
          period && (period.status === 'active' || period.status === 'pending');
        const deadline = open
          ? started + Date.parse(period.endsAt) - Date.parse(serverNow)
          : null;
        if (deadline !== null && deadline <= performance.now()) {
          set(undefined);
          // A near-deadline response can still be open at the server's
          // timestamp. Hide its preview and check again after the boundary.
          retryExpiry.current = window.setTimeout(
            () => void load(),
            Date.parse(period!.endsAt) - Date.parse(serverNow) + 100,
          );
          return;
        }
        if (period?.status !== 'pending') fail('');
        set({ data: reading, deadline });
      } catch (e) {
        if (ticket !== generation.current) return;
        const code = (e as Issue).code;
        // Only this explicit test response guarantees the write did not happen.
        if (code !== 'SIMULATED_OUTAGE') set(undefined);
        fail(code || 'NETWORK');
      } finally {
        if (cmd) writing.current = false;
        if (ticket === generation.current) wait(false);
      }
    },
    [session],
  );

  useEffect(() => {
    void load();
    function sync() {
      if (!document.hidden) void load();
      else if (!writing.current) {
        ++generation.current;
        set(undefined);
      }
    }
    document.addEventListener('visibilitychange', sync);
    return () => {
      ++generation.current;
      window.clearTimeout(retryExpiry.current);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [load]);
  useEffect(() => {
    if (!snapshot || snapshot.deadline === null) return;
    const remaining = snapshot.deadline - performance.now();
    const timer = window.setTimeout(
      () => {
        set(undefined);
        void load();
      },
      Math.max(0, remaining),
    );
    const check = window.setTimeout(() => {
      if (!document.hidden) void load(undefined, true);
    }, 12000);
    return () => {
      clearTimeout(timer);
      clearTimeout(check);
    };
  }, [snapshot, load]);
  return { data: snapshot?.data, busy, error, load };
}

export default function SubscriptionLab({ session }: { session: Session }) {
  const { lang } = useCopy();
  const w = useWords();
  const { data, busy, error, load } = useSimulation(session);
  const [question, ask] = useState<number>();
  const focusStatus = useRef(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  function keep() {
    ask(undefined);
    window.requestAnimationFrame(() => cancelButton.current?.focus());
  }
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!busy && focusStatus.current) {
      focusStatus.current = false;
      if (document.activeElement === document.body) heading.current?.focus();
    }
  }, [busy]);
  const period = data?.period;
  const state = period?.status;
  const open = state === 'pending' || state === 'active';
  const cycle = period?.cycle ?? 0;
  const sample = data?.preview;
  const date = new Intl.DateTimeFormat(w('uk-UA', 'en-GB'), {
    timeZone: 'Europe/Kyiv',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const status = {
    pending: w('Очікує підтвердження', 'Awaiting confirmation'),
    active: w('Доступ активний', 'Access active'),
    expired: w('Строк минув', 'Expired'),
    cancelled: w('Підписку скасовано', 'Subscription cancelled'),
    revoked: w('Доступ відкликано', 'Access revoked'),
  };
  const failure =
    error === 'SIMULATED_OUTAGE'
      ? w(
          'Імітація збою. Сервіс не підтвердив доступ. Можна спробувати ще раз.',
          'Simulated outage. The service did not confirm access. You can try again.',
        )
      : error === 'SESSION_EXPIRED' ||
          error === 'AUTH_REQUIRED' ||
          error === 'FORBIDDEN' ||
          error === 'CSRF_REJECTED'
        ? w(
            'Сеанс завершився або права змінилися. Увійдіть знову.',
            'Session or permissions changed. Sign in again.',
          )
        : error === 'INVALID_CYCLE'
          ? w(
              'Період змінився. Оновіть стан перед наступною дією.',
              'The period changed. Refresh before trying again.',
            )
          : w(
              'Не вдалося перевірити доступ. Оновіть стан. Каталог працює окремо.',
              'Could not verify access. Refresh the status. The catalogue is independent.',
            );
  const copy = adCopy[lang];
  function send(action?: Action) {
    ask(undefined);
    focusStatus.current = true;
    void load(
      action
        ? { action, cycle: cycle + Number(action === 'begin') }
        : undefined,
    );
  }
  return (
    <div className="subscription-lab">
      <a className="return" href="/team/places">
        <ArrowLeft aria-hidden="true" />
        {w('Усі заклади', 'All places')}
      </a>
      <div className="lab-intro">
        <div className="lab-kicker">
          <FlaskConical aria-hidden="true" />
          {w('Симуляція без оплати', 'Simulation · no payment')}
        </div>
        <h1>{w('Підписка закладу', 'Venue subscription')}</h1>
        <p>
          {w(
            'П’ять хвилин на перевірку доступу до рекламного макета. Без картки, списань і автоматичного поновлення.',
            'Test access to an ad preview for five minutes. No card, charges or automatic renewal.',
          )}
        </p>
      </div>
      <div className="lab-columns">
        <section className="lab-status" aria-labelledby="lab-state">
          <div className="lab-top">
            <span>
              {period
                ? w('Період', 'Period') + ' ' + cycle
                : w('Стан підписки', 'Subscription status')}
            </span>
            <button type="button" disabled={busy} onClick={() => send()}>
              <RefreshCw aria-hidden="true" />
              {w('Оновити', 'Refresh')}
            </button>
          </div>
          <h2
            id="lab-state"
            ref={heading}
            tabIndex={-1}
            aria-live="polite"
            data-state={state}
          >
            {state
              ? status[state]
              : busy
                ? w('Перевіряємо…', 'Checking…')
                : !data
                  ? w('Стан невідомий', 'Status unavailable')
                  : w('Ще не розпочато', 'Ready to start')}
          </h2>
          {error && <p role="alert">{failure}</p>}
          {data && (
            <>
              {open && period ? (
                <p className="lab-until">
                  <Timer aria-hidden="true" />
                  {w('До', 'Until')}{' '}
                  <time dateTime={period.endsAt}>
                    {date.format(Date.parse(period.endsAt))}
                  </time>
                  {w('за Києвом', 'Kyiv time')}
                </p>
              ) : (
                <p>
                  {w(
                    'Новий період відкриє макет лише після окремого підтвердження.',
                    'Starting a period requires a separate confirmation to unlock the preview.',
                  )}
                </p>
              )}
              <div className="lab-actions" aria-busy={busy}>
                {!open ? (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => send('begin')}
                  >
                    {period
                      ? w('Новий період', 'New period')
                      : w('Почати перевірку', 'Start simulation')}
                    <ArrowRight aria-hidden="true" />
                  </button>
                ) : question === cycle ? (
                  <div
                    className="lab-confirm"
                    role="group"
                    aria-labelledby="lab-question"
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        keep();
                      }
                    }}
                  >
                    <strong id="lab-question">
                      {w(
                        'Скасувати підписку зараз?',
                        'Cancel the subscription now?',
                      )}
                    </strong>
                    <p>
                      {w(
                        'Період завершиться одразу. Для нового доступу потрібно почати знову.',
                        'The period ends immediately. You will need to start again to regain access.',
                      )}
                    </p>
                    <button
                      className="secondary"
                      autoFocus
                      disabled={busy}
                      onClick={keep}
                    >
                      {w('Залишити', 'Keep subscription')}
                    </button>
                    <button
                      className="lab-stop"
                      disabled={busy}
                      onClick={() => send('cancel')}
                    >
                      {w('Так, скасувати', 'Yes, cancel')}
                    </button>
                  </div>
                ) : (
                  <>
                    {state === 'pending' && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => send('confirm')}
                      >
                        <Check aria-hidden="true" />
                        {error === 'SIMULATED_OUTAGE'
                          ? w('Повторити підтвердження', 'Retry confirmation')
                          : w('Підтвердити доступ', 'Confirm access')}
                      </button>
                    )}
                    <button
                      className="secondary"
                      disabled={busy}
                      ref={cancelButton}
                      onClick={() => ask(cycle)}
                    >
                      {w('Скасувати підписку', 'Cancel subscription')}
                    </button>
                  </>
                )}
              </div>
              {data.result === 'ignored' && !busy && (
                <p role="status">
                  {w(
                    'Повторна або застаріла дія. Доступ не змінився.',
                    'Duplicate or outdated action. Access is unchanged.',
                  )}
                </p>
              )}
              {open && question !== cycle && (
                <details className="lab-events">
                  <summary>{w('Тестові події', 'Test events')}</summary>
                  <div>
                    {state === 'pending' ? (
                      <button disabled={busy} onClick={() => send('outage')}>
                        {w('Імітувати збій сервісу', 'Simulate service outage')}
                      </button>
                    ) : (
                      <button disabled={busy} onClick={() => send('confirm')}>
                        {w('Повторити ту саму подію', 'Replay confirmation')}
                      </button>
                    )}
                    <button disabled={busy} onClick={() => send('expire')}>
                      {w('Завершити строк зараз', 'Expire now')}
                    </button>
                    <button disabled={busy} onClick={() => send('revoke')}>
                      {w('Відкликати доступ', 'Revoke access')}
                    </button>
                  </div>
                </details>
              )}
            </>
          )}
        </section>
        <section className="lab-benefit" aria-labelledby="lab-preview">
          <h2 id="lab-preview">{w('Рекламний макет', 'Ad preview')}</h2>
          {sample ? (
            <div className="lab-ad">
              <div className="paid-caption">
                <span>{copy.label}</span>
                {copy.sample}
              </div>
              <strong>{sample.name[lang]}</strong>
              <span>
                {w('Текст кнопки', 'Button label')} · {copy[sample.creative]}
              </span>
            </div>
          ) : (
            <div className="lab-locked">
              <LockKeyhole aria-hidden="true" />
              {w(
                'Макет доступний лише протягом активного періоду.',
                'The preview is available only during an active period.',
              )}
            </div>
          )}
          <p>
            {w(
              'Це приватний приклад. Він не запускає рекламу й не впливає на публікацію чи порядок закладів.',
              'This private preview never runs an ad or affects listings or their order.',
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
