import { useEffect, useState } from 'react';
import { RefreshCw, Timer } from 'lucide-react';
import {
  maxWaitMinutes,
  waitWindowMs,
  type WaitCommand,
} from '@underlocal/contracts/wait';
import { useWait, WaitSummary } from '../wait';
import { useWords } from './fields';
import { request, type Session, type Issue } from './request';

type Props = { place: string; session: Session; role: 'team' | 'owner' };
export function WaitEditor({ place, session, role }: Props) {
  const { estimate, desk, refresh, failed } = useWait(place, role);
  const [busy, setBusy] = useState(false);
  const [status, show] = useState('');
  const [error, fail] = useState('');
  const w = useWords();
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => show(''), 4500);
    return () => window.clearTimeout(timer);
  }, [status]);
  const title = w('Черга зараз', 'Current queue');
  const lifetime = waitWindowMs / 60_000;
  async function update(minutes: number | null) {
    if (!desk || busy) return;
    const { expectedVersion, placeVersion } = desk;
    const command: WaitCommand =
      minutes === null
        ? { action: 'revoke', expectedVersion, placeVersion }
        : {
            action: 'report',
            expectedVersion,
            placeVersion,
            minutes,
            observedAt: 'now',
          };
    setBusy(true);
    fail('');
    show('');
    try {
      await request('waits/' + place, session, command, 'POST', role);
      show(
        minutes === null
          ? w('Оцінку відкликано.', 'Estimate withdrawn.')
          : w('Оцінку опубліковано.', 'Estimate published.'),
      );
    } catch (e) {
      const code = (e as Issue).code;
      fail(
        code === 'VERSION_CONFLICT'
          ? w(
              'Дані змінилися. Звірте чергу й повторіть дію.',
              'Data changed. Check the latest queue and try again.',
            )
          : [
                'FORBIDDEN',
                'AUTH_REQUIRED',
                'SESSION_EXPIRED',
                'CSRF_REJECTED',
              ].includes(code)
            ? w(
                'Перевірте свій доступ до закладу.',
                'Check your access to this venue.',
              )
            : code === 'RATE_LIMITED'
              ? w(
                  'Забагато оновлень. Спробуйте пізніше.',
                  'Too many updates. Try again later.',
                )
              : w(
                  'Не вдалося підтвердити дію. Перевірте поточну оцінку.',
                  'Could not confirm the change. Check the current estimate.',
                ),
      );
    } finally {
      refresh();
      setBusy(false);
    }
  }
  return (
    <section className="wait-editor" aria-label={title} aria-busy={busy}>
      <div className="wait-info">
        {estimate ? (
          <WaitSummary estimate={estimate} />
        ) : (
          <div className="wait-summary">
            <Timer aria-hidden="true" size={21} />
            <div>
              <strong>{title}</strong>
              <span>
                {failed || !navigator.onLine
                  ? w('Оцінка недоступна', 'Estimate unavailable')
                  : desk
                    ? w('Свіжої оцінки немає', 'No recent estimate')
                    : w('Оновлюємо…', 'Updating…')}
              </span>
            </div>
          </div>
        )}
        {estimate && desk?.canRevoke && (
          <button
            type="button"
            className="wait-clear"
            onClick={() => void update(null)}
            disabled={busy}
          >
            {w('Відкликати', 'Withdraw')}
          </button>
        )}
        {failed && (
          <button type="button" className="wait-clear" onClick={refresh}>
            <RefreshCw size={16} />
            {w('Повторити', 'Retry')}
          </button>
        )}
      </div>
      {desk && (
        <form
          className="wait-form"
          key={desk.placeVersion + '-' + desk.expectedVersion}
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get('minutes');
            if (typeof value === 'string' && value.trim())
              void update(Number(value));
          }}
        >
          <label>
            {w('Очікування зараз, хв', 'Current wait, min')}
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={maxWaitMinutes}
              step={1}
              name="minutes"
              required
              placeholder={'0–' + maxWaitMinutes}
              disabled={busy}
              onInput={() => {
                fail('');
                show('');
              }}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy
              ? w('Зберігаємо…', 'Saving…')
              : w('Повідомити', 'Report wait')}
          </button>
          <small>
            {w(
              '0 — без черги. Оцінку публікуємо одразу на ' + lifetime + ' хв.',
              '0 means no queue. Published immediately for ' +
                lifetime +
                ' min.',
            )}
          </small>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
