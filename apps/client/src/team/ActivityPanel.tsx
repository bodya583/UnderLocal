import { useEffect, useState } from 'react';
import { ChartNoAxesColumn, ChevronDown, RefreshCw } from 'lucide-react';
import {
  activityReport,
  activityMinimum,
  activityDays,
  activityVenue,
  type ActivityReport,
} from '@underlocal/contracts/activity';
import { nextKyivDay } from '@underlocal/contracts/fynway';
import { useCopy } from '../prototype/locale';
import { useWords } from './fields';
import './activityPanel.css';

const enabled = !!document.querySelector(
  'meta[name="fynway-activity"][content="report"]',
);
export function ActivityPanel({ place }: { place: string }) {
  const w = useWords();
  const [open, toggle] = useState(false);
  if (!enabled || !activityVenue.safeParse(place).success) return null;
  return (
    <section className="venue-activity">
      <button
        className="activity-toggle"
        type="button"
        aria-controls="activity-report"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <ChartNoAxesColumn size={20} />
        {w('Статистика картки', 'Profile activity')}
        <ChevronDown size={19} />
      </button>
      <div id="activity-report" hidden={!open}>
        {open && <Report key={place} place={place} />}
      </div>
    </section>
  );
}
function Report({ place }: { place: string }) {
  const { lang, t } = useCopy();
  const w = useWords();
  const [windowSize, period] = useState(7);
  const [attempt, retry] = useState(0);
  const [result, set] = useState<ActivityReport>();
  const [error, fail] = useState('');
  useEffect(() => {
    let task: AbortController | undefined;
    let timer: number | undefined;
    const clear = () => {
      task?.abort();
      window.clearTimeout(timer);
      set(undefined);
    };
    async function load() {
      clear();
      fail('');
      if (document.hidden) return;
      const controller = new AbortController();
      task = controller;
      try {
        const response = await fetch('/api/owner/activity/' + place, {
          cache: 'no-store',
          credentials: 'same-origin',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8500),
          ]),
        });
        if (!response.ok) throw Error(String(response.status));
        const report = activityReport.parse((await response.json()).data);
        if (controller.signal.aborted) return;
        set(report);
        const midnight = nextKyivDay(Date.now());
        if (midnight)
          timer = window.setTimeout(
            load,
            Math.max(1000, midnight - Date.now() + 500),
          );
      } catch (err) {
        if (!controller.signal.aborted) fail((err as Error).message || 'error');
      }
    }
    void load();
    document.addEventListener('visibilitychange', load);
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', load);
    return () => {
      task?.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', load);
    };
  }, [attempt, place]);
  const refresh = w('Оновити статистику', 'Refresh activity');
  if (!result)
    return error ? (
      <div className="activity-failure" role="alert">
        {['401', '403'].includes(error)
          ? w(
              'Немає доступу до статистики цього закладу.',
              'You do not have access to this report.',
            )
          : w(
              'Статистика тимчасово недоступна.',
              'Activity is temporarily unavailable.',
            )}
        <button
          type="button"
          className="secondary"
          onClick={() => retry((n) => n + 1)}
        >
          {refresh}
        </button>
      </div>
    ) : (
      <p className="activity-progress" role="status">
        {t.loading}
      </p>
    );
  const days = result.days.slice(0, windowSize);
  const covered = days.filter((day) => day.counts !== null).length;
  const titles = {
    profile: w('Картка', 'Profile'),
    menu: w('Меню', 'Menu'),
    directions: w('Маршрут', 'Directions'),
  };
  const kinds = ['profile', 'menu', 'directions'] as const;
  const range = new Intl.DateTimeFormat(lang === 'uk' ? 'uk-UA' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const first = days[days.length - 1].day;
  const last = days[0].day;
  const maximum = Math.max(
    1,
    ...days.flatMap(({ counts }) => kinds.map((k) => counts?.[k] ?? 0)),
  );
  const small = '1–' + (activityMinimum - 1);
  const na = w('Немає даних', 'No data');
  return (
    <div className="activity-body">
      <div className="activity-head">
        <div
          className="activity-range"
          role="group"
          aria-label={w('Завершені дні', 'Completed days')}
        >
          {[7, activityDays].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={windowSize === n}
              onClick={() => period(n)}
            >
              {n + w(' днів', ' days')}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="activity-reload"
          onClick={() => retry((n) => n + 1)}
          aria-label={refresh}
          title={refresh}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      <div className="activity-coverage" role="status">
        <strong>{range.formatRange(new Date(first), new Date(last))}</strong>
        <span>
          {w('Днів із даними', 'Days with data')} · {covered} / {windowSize} ·{' '}
          {w('Київ', 'Kyiv')}
        </span>
      </div>
      {!result.collecting && (
        <p className="activity-paused">
          {w(
            'Збір вимкнено. Доступні лише попередні підсумки.',
            'Collection is off. Only previous counts are available.',
          )}
        </p>
      )}
      {!covered ? (
        <p className="activity-empty">
          {w(
            'За цей період ще немає даних. Дії за сьогодні з’являться після опівночі.',
            'No data for this period. Today’s activity appears after midnight.',
          )}
        </p>
      ) : (
        <>
          <div
            className="activity-scroll"
            role="region"
            aria-label={w('Денні підсумки', 'Daily counts')}
            tabIndex={0}
          >
            <table>
              <caption className="sr-only">
                {w(
                  'Дії за завершені дні за київським часом',
                  'Actions by completed day in Kyiv time',
                )}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{w('Дата', 'Date')}</th>
                  {kinds.map((k) => (
                    <th scope="col" key={k}>
                      {titles[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days.map(({ day, counts }) => (
                  <tr key={day}>
                    <th scope="row">
                      <time
                        dateTime={day}
                        aria-label={range.format(new Date(day))}
                      >
                        {day.slice(8)}.{day.slice(5, 7)}
                      </time>
                    </th>
                    {!counts ? (
                      <td colSpan={3}>{na}</td>
                    ) : (
                      kinds.map((k) => (
                        <td key={k}>
                          {counts[k] === null ? (
                            <span className="activity-hidden">
                              <span className="sr-only">
                                {w('Приховано', 'Hidden')}{' '}
                              </span>
                              {small}
                            </span>
                          ) : (
                            <span className="activity-value">
                              {counts[k]}
                              {!!counts[k] && (
                                <i
                                  aria-hidden="true"
                                  style={{
                                    transform:
                                      'scaleX(' + counts[k] / maximum + ')',
                                  }}
                                />
                              )}
                            </span>
                          )}
                        </td>
                      ))
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="activity-legend">
            <b>{small}</b>{' '}
            {w(
              '— точну кількість приховано. 0 — за день зафіксовано лише інші дії. Без жодного запису показуємо «Немає даних».',
              '— exact count hidden. 0 means only other actions were recorded that day. Days without records show “No data”.',
            )}
          </p>
        </>
      )}
      <p className="activity-note">
        {w(
          'Тестові картки · враховано лише дії за згодою. Це не кількість людей, візитів або продажів.',
          'Sample venues · only opted-in actions. Counts do not measure people, visits or sales.',
        )}
      </p>
      <details>
        <summary>{w('Що саме рахуємо', 'What we count')}</summary>
        <dl>
          <dt>{titles.profile}</dt>
          <dd>
            {w(
              'Відкриття повної картки закладу. Короткий перегляд на карті пропускаємо.',
              'Full profile opens. Map previews are excluded.',
            )}
          </dd>
          <dt>{titles.menu}</dt>
          <dd>
            {w(
              'Відкриття завантаженого меню зі стравами або фото.',
              'Opens of a loaded menu containing dishes or a photo.',
            )}
          </dd>
          <dt>{titles.directions}</dt>
          <dd>
            {w(
              'Натискання кнопки переходу до навігації. Чи дійшла людина, ми не знаємо.',
              'Clicks through to navigation. Arrival is unknown.',
            )}
          </dd>
        </dl>
        <p>
          {w(
            'Повтори однієї дії протягом хвилини на відкритій сторінці пропускаємо. Дані за сьогодні ще не показуємо.',
            'Repeated actions on the same page within a minute are skipped. Today is excluded.',
          )}
        </p>
      </details>
    </div>
  );
}
