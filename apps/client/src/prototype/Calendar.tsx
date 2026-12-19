import { CalendarDays, Tag } from 'lucide-react';
import {
  kyivMinute,
  shiftDate,
  noticeState,
  type Announcement,
  type SpecialDay,
  type Text,
} from '@underlocal/contracts/fynway';
import { calendarLabels } from '../calendarLabels';
import { useCopy } from './locale';
import './calendar.css';

function localDate(date: string, lang: string) {
  const stamp = Date.parse(date + 'T12:00Z');
  if (!Number.isFinite(stamp)) return '—';
  return new Date(stamp).toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
function Original({ text }: { text: Text }) {
  const { lang } = useCopy();
  const translated = lang !== text.lang && text.translation;
  return (
    <span lang={translated ? lang : text.lang}>
      {translated || text.original}
    </span>
  );
}

type ListedDay = Omit<SpecialDay, 'checkedAt'> & { checkedAt: string | null };
export function SpecialHours({
  days,
  now,
  preview = false,
}: {
  days: ListedDay[];
  now: number;
  preview?: boolean;
}) {
  const { lang, t, date } = useCopy(),
    l = calendarLabels[lang];
  const local = kyivMinute(now);
  if (!local) return null;
  const today = local.slice(0, 10);
  const visible = days
    .filter(
      (d) =>
        d.date >= today ||
        (d.date === shiftDate(today, -1) &&
          !days.some((d) => d.date === today) &&
          d.intervals.some((i) => i.endDayOffset && i.end > local.slice(11))),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!visible.length) return null;
  return (
    <aside className="special-hours">
      <strong>
        <CalendarDays />
        {l.hours}
      </strong>
      {visible.map((day, index) => {
        const cutsTail = days.some((d) => d.date === shiftDate(day.date, 1));
        return (
          <div key={index}>
            <span>
              {day.date === today && l.today + ' · '}
              <time dateTime={day.date}>{localDate(day.date, lang)}</time>
            </span>
            <b>
              {day.state === 'closed'
                ? t.closed
                : day.state === 'unknown'
                  ? t.hourShort
                  : day.intervals
                      .map(
                        (i) =>
                          i.start +
                          '–' +
                          (i.endDayOffset && cutsTail ? '00:00' : i.end) +
                          (i.endDayOffset ? ' (' + t.nextDay + ')' : ''),
                      )
                      .join(', ')}
            </b>
            <small>
              {day.checkedAt
                ? t.checked + ' ' + date(day.checkedAt)
                : preview
                  ? l.unverified
                  : null}
            </small>
          </div>
        );
      })}
    </aside>
  );
}

type ListedNotice = Omit<Announcement, 'checkedAt'> & {
  checkedAt: string | null;
  cancelled?: boolean;
};
export function Notices({
  items,
  now,
  preview = false,
}: {
  items: ListedNotice[];
  now: number;
  preview?: boolean;
}) {
  const { lang, t, date } = useCopy(),
    l = calendarLabels[lang];
  const rows = items
    .map((n) => ({ n, state: noticeState(n, now) }))
    .filter(
      ({ state }) => preview || state === 'active' || state === 'upcoming',
    )
    .sort((a, b) => a.n.start.localeCompare(b.n.start));
  if (!rows.length) return null;
  return (
    <aside className="place-news" aria-label={l.news}>
      <h4>{l.news}</h4>
      {rows.map(({ n, state }, index) => {
        const Icon = n.kind === 'offer' ? Tag : CalendarDays;
        return (
          <div key={index} className="notice-line">
            <div className="notice-label">
              <Icon />
              {l[n.kind]}
              <span data-active={state === 'active'}>{l[state]}</span>
            </div>
            <strong>
              <Original text={n.title} />
            </strong>
            <div className="notice-period">
              <time dateTime={n.start}>
                {localDate(n.start.slice(0, 10), lang)} · {n.start.slice(11)}
              </time>
              {' – '}
              <time dateTime={n.end}>
                {n.end.slice(0, 10) !== n.start.slice(0, 10) &&
                  localDate(n.end.slice(0, 10), lang) + ' · '}
                {n.end.slice(11)}
              </time>{' '}
              · {t.zone}
            </div>
            <p>
              <Original text={n.terms} />
            </p>
            <small>
              {n.checkedAt
                ? t.checked + ' ' + date(n.checkedAt)
                : preview
                  ? l.unverified
                  : null}
            </small>
          </div>
        );
      })}
    </aside>
  );
}
