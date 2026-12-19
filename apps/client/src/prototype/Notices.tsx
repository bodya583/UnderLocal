import { useEffect, useState } from 'react';
import { Bell, BellOff, ChevronRight, Check, RefreshCw } from 'lucide-react';
import {
  noticeFeedResponse,
  type NoticeTopic,
  type NoticeItem,
} from '@underlocal/contracts/notices';
import { disableNotices, enableNotices, type useNotices } from '../notices';
import { useCopy } from './locale';
import { read } from './catalogue';
import './notices.css';

type Props = { state: ReturnType<typeof useNotices> };
export default function Notices({ state }: Props) {
  const { lang, t } = useCopy();
  const uk = lang === 'uk';
  const w = (u: string, e: string) => (uk ? u : e);
  const { device, permission, pending, busy, ready, issue, unconfirmed } =
    state;
  const [topic, choose] = useState<NoticeTopic>(
    device.status === 'active' ? device.topic : 'catalogue',
  );
  const active = device.status === 'active';
  const blocked = permission === 'denied';
  const unsupported = permission === 'unsupported';
  const canEnable =
    ready && !unconfirmed && !unsupported && !blocked && !pending;
  const selected = active ? device.topic : null;
  useEffect(() => {
    if (selected) choose(selected);
  }, [selected]);
  const description = {
    network: w(
      'Сервер не відповів. Перевірте з’єднання й повторіть спробу.',
      'No response from the server. Check your connection and try again.',
    ),
    storage: w(
      'Щоб зберегти підписку, дозвольте сайту зберігати дані.',
      'Allow site data to save your subscription.',
    ),
    delivery: w(
      'Браузер не зміг показати повідомлення. Останні зміни доступні нижче.',
      'Your browser could not show a notification. Recent updates are below.',
    ),
    dismissed: w(
      'Дозвіл не надано. Можна повернутися до цього пізніше.',
      'No permission was given. You can come back later.',
    ),
    invalid: w(
      'Підключення до сповіщень втрачено. Оновіть сторінку та ввімкніть їх знову.',
      'Notification access was lost. Reload the page and enable notifications again.',
    ),
  };
  const headline = pending
    ? w('Показ зупинено', 'Delivery stopped')
    : unconfirmed
      ? w('Підписку ще не підтверджено', 'Subscription not confirmed yet')
      : blocked
        ? w('Заблоковано браузером', 'Blocked by your browser')
        : unsupported
          ? w('Недоступні у цьому браузері', 'Unavailable in this browser')
          : active
            ? w('Сповіщення увімкнено', 'Notifications are on')
            : device.status === 'expired'
              ? w('Підписка завершилась', 'Subscription expired')
              : device.status === 'revoked'
                ? w('Сповіщення вимкнено', 'Notifications are off')
                : w('Оновлення закладів', 'Venue updates');
  const info = pending
    ? w(
        'Відкликання підтвердимо, коли відновиться зв’язок.',
        'We’ll confirm cancellation when the connection returns.',
      )
    : blocked
      ? w(
          'Дозвольте сповіщення в налаштуваннях сайту у браузері, потім поверніться сюди.',
          'Allow notifications in your browser’s site settings, then return here.',
        )
      : unsupported
        ? w(
            'Переглядайте оновлення тут без сповіщень.',
            'You can still check updates on this page.',
          )
        : w(
            'Повідомимо про оновлення, поки ви переглядаєте Fynway. Не частіше ніж раз на 24 години, з 09:00 до 21:00 за Києвом.',
            'Get updates while viewing Fynway. At most once every 24 hours, from 09:00 to 21:00 Kyiv time.',
          );
  const changed = active && device.topic !== topic;
  const off =
    blocked ||
    unsupported ||
    pending ||
    device.status === 'revoked' ||
    device.status === 'expired';
  return (
    <div className="nt-page">
      <div className="nt-heading" role="status">
        <span className="nt-icon" aria-hidden="true">
          {off ? <BellOff /> : <Bell />}
        </span>
        <div>
          <h3>{headline}</h3>
          <small>{w('Локальна перевірка', 'Local pilot')}</small>
        </div>
      </div>
      <p>{info}</p>
      <div
        className="nt-topics"
        role="group"
        aria-label={w('Тема оновлень', 'Update topic')}
      >
        {(['catalogue', 'coffee'] as const).map((key) => (
          <button
            key={key}
            className={'nt-' + key}
            aria-pressed={topic === key}
            disabled={busy}
            onClick={() => choose(key)}
          >
            {key === 'coffee'
              ? w('Є кава', 'Serves coffee')
              : w('Усі заклади', 'All venues')}
            {topic === key && <Check aria-hidden="true" />}
          </button>
        ))}
      </div>
      {!unsupported && !blocked && !pending && !unconfirmed && (
        <p className="nt-fine">
          {active
            ? w('До ', 'Until ') +
              new Date(device.expires).toLocaleDateString(
                uk ? 'uk-UA' : 'en-GB',
                {
                  timeZone: 'Europe/Kyiv',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                },
              ) +
              (device.lang === 'uk'
                ? w(' · Українською', ' · Ukrainian')
                : w(' · Англійською', ' · English'))
            : w(
                'Підписка діє 30 днів у цьому браузері. Мова така сама, як на сайті. На екрані блокування не буде назви й адреси закладу. Вимкнути можна тут.',
                'For this browser for 30 days, in the site language. No venue name or address on the lock screen. Turn off here anytime.',
              )}
        </p>
      )}
      <div className="nt-actions" aria-busy={busy}>
        {canEnable && (!active || changed) && (
          <button
            className="primary nt-subscribe"
            disabled={busy}
            onClick={() => void enableNotices(topic)}
          >
            {busy
              ? t.loading
              : changed
                ? w('Зберегти тему', 'Save topic')
                : w('Увімкнути сповіщення', 'Turn on notifications')}
          </button>
        )}
        {(active || unconfirmed) && (
          <button
            className="secondary nt-unsubscribe"
            disabled={busy}
            onClick={() => void disableNotices()}
          >
            <BellOff aria-hidden="true" />
            {w('Вимкнути на цьому пристрої', 'Turn off on this device')}
          </button>
        )}
      </div>
      {issue && (
        <div className="nt-error" role="alert">
          <p>{description[issue]}</p>
          {issue === 'network' && (
            <button onClick={state.retry}>
              <RefreshCw aria-hidden="true" />
              {t.retry}
            </button>
          )}
        </div>
      )}
      <Updates key={topic} topic={topic} />
    </div>
  );
}

function Updates({ topic }: { topic: NoticeTopic }) {
  const { lang, t } = useCopy();
  const [feed, set] = useState<NoticeItem[] | null>();
  const [attempt, update] = useState(0);
  useEffect(() => {
    const job = new AbortController();
    set(undefined);
    read('notifications/feed?topic=' + topic, noticeFeedResponse, job.signal)
      .then(({ data: v }) => {
        if (!job.signal.aborted) set(v);
      })
      .catch(() => {
        if (!job.signal.aborted) set(null);
      });
    return () => job.abort();
  }, [topic, attempt]);
  const uk = lang === 'uk';
  return (
    <section className="nt-updates" aria-busy={feed === undefined}>
      <div>
        <h3>{uk ? 'Останні оновлення' : 'Recent updates'}</h3>
        <button
          className="nt-reload"
          disabled={feed === undefined}
          aria-label={uk ? 'Оновити список' : 'Refresh updates'}
          onClick={() => update((i) => i + 1)}
        >
          <RefreshCw aria-hidden="true" />
        </button>
      </div>
      {feed === undefined ? (
        <p role="status">{t.loading}</p>
      ) : feed === null ? (
        <div role="alert">
          <p>{t.apiIssue}</p>
          <button className="secondary" onClick={() => update((i) => i + 1)}>
            {t.retry}
          </button>
        </div>
      ) : !feed.length ? (
        <p>{uk ? 'Поки немає публікацій.' : 'No publications yet.'}</p>
      ) : (
        feed.map(({ id, name, published }) => (
          <a key={id} href={'/places/' + id}>
            <span>
              {lang === name.lang
                ? name.original
                : (name.translation ?? name.original)}
              <time dateTime={published}>
                {new Date(published).toLocaleString(uk ? 'uk-UA' : 'en-GB', {
                  timeZone: 'Europe/Kyiv',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · {uk ? 'Київ' : 'Kyiv'}
              </time>
            </span>
            <ChevronRight aria-hidden="true" />
          </a>
        ))
      )}
    </section>
  );
}
