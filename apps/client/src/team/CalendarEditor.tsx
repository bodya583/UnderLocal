import { CalendarPlus, Plus, Trash2 } from 'lucide-react';
import type { ComponentType } from 'react';
import {
  calendarIssue,
  noticeIssue,
  kyivMinute,
  shiftDate,
  noticeState,
  type Text,
} from '@underlocal/contracts/fynway';
import type { CalendarDraft, Draft } from '@underlocal/contracts/editor';
import { useCopy } from '../prototype/locale';
import { calendarLabels } from '../calendarLabels';
import { Notices, SpecialHours } from '../prototype/Calendar';

type Props = {
  value: CalendarDraft;
  hours: NonNullable<Draft['hours']>;
  change: (next: CalendarDraft) => void;
  Translation: ComponentType<{
    label: string;
    value: Text | null;
    set: (next: Text | null) => void;
    required?: boolean;
    multiline?: boolean;
  }>;
};
export function CalendarEditor({ value, hours, change, Translation }: Props) {
  const { lang, t } = useCopy(),
    l = calendarLabels[lang];
  const data = structuredClone(value);
  const { overrides, notices } = data;
  const now = Date.now(),
    today = kyivMinute(now)?.slice(0, 10);
  if (!today) return <p role="alert">{l.unknown}</p>;
  const tomorrow = shiftDate(today, 1);
  const issue = calendarIssue(overrides, hours);
  const add = (fn: () => void) => {
    fn();
    change(data);
  };
  type Row =
    CalendarDraft['overrides'][number] | CalendarDraft['notices'][number];
  function edit(row: Row, fn: () => void) {
    row.checkedAt = null;
    add(fn);
  }
  function evidence(row: Row, invalid: boolean) {
    return (
      <>
        <label>
          {l.reference}
          <input
            value={row.reference}
            required
            maxLength={300}
            onChange={(e) => edit(row, () => (row.reference = e.target.value))}
          />
        </label>
        <label className="tick">
          <input
            type="checkbox"
            checked={!!row.checkedAt}
            disabled={invalid || !row.reference.trim()}
            onChange={(e) =>
              add(
                () =>
                  (row.checkedAt = e.target.checked
                    ? new Date().toISOString()
                    : null),
              )
            }
          />
          {'kind' in row ? l.reviewed : l.checkedHours}
        </label>
      </>
    );
  }
  function remove(fn: () => void) {
    return (
      <button type="button" className="calendar-remove" onClick={() => add(fn)}>
        <Trash2 />
        {l.delete}
      </button>
    );
  }
  const time = () => ({
    start: '10:00',
    end: '18:00',
    endDayOffset: 0 as const,
  });
  const text = (): Text => ({ lang, original: '', translation: null });
  return (
    <div className="calendar-editor">
      <div>
        <h3>{l.hours}</h3>
        <p>{l.overrideHint}</p>
      </div>
      {overrides.map((row, i) => (
        <fieldset className="date-editor" key={i}>
          <legend>
            {l.exception} · {i + 1}
          </legend>
          <div className="pair">
            <label>
              {l.date}
              <input
                type="date"
                required
                value={row.date}
                onChange={(e) => edit(row, () => (row.date = e.target.value))}
              />
            </label>
            <label>
              {t.schedule}
              <select
                value={row.state}
                onChange={(e) =>
                  edit(row, () => {
                    row.state = e.target.value as typeof row.state;
                    row.intervals = row.state === 'intervals' ? [time()] : [];
                  })
                }
              >
                <option value="intervals">{l.hours}</option>
                <option value="closed">{t.closed}</option>
                <option value="unknown">{t.hourShort}</option>
              </select>
            </label>
          </div>
          {row.intervals.map((slot, j) => (
            <div className="dated-slot" key={j}>
              <div className="pair">
                {(['start', 'end'] as const).map((side) => (
                  <label key={side}>
                    {side === 'start' ? l.starts : l.ends}
                    <input
                      type="time"
                      required
                      value={slot[side]}
                      onChange={(e) =>
                        edit(row, () => (slot[side] = e.target.value))
                      }
                    />
                  </label>
                ))}
              </div>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={!!slot.endDayOffset}
                  onChange={(e) =>
                    edit(
                      row,
                      () => (slot.endDayOffset = e.target.checked ? 1 : 0),
                    )
                  }
                />
                {t.nextDay}
              </label>
              {row.intervals.length > 1 &&
                remove(() => {
                  row.intervals.splice(j, 1);
                  row.checkedAt = null;
                })}
            </div>
          ))}
          {row.state === 'intervals' && row.intervals.length < 8 && (
            <button
              className="secondary"
              type="button"
              onClick={() => edit(row, () => row.intervals.push(time()))}
            >
              <Plus />
              {l.slot}
            </button>
          )}
          {evidence(row, !!issue)}
          {remove(() => overrides.splice(i, 1))}
        </fieldset>
      ))}
      {issue && <p role="alert">{l[issue]}</p>}
      {overrides.length < 60 && (
        <button
          className="secondary add-day"
          type="button"
          onClick={() =>
            add(() => {
              let date = today;
              while (overrides.some((r) => r.date === date))
                date = shiftDate(date, 1);
              overrides.push({
                date,
                state: 'intervals',
                intervals: [time()],
                reference: '',
                checkedAt: null,
              });
            })
          }
        >
          <CalendarPlus />
          {l.exception}
        </button>
      )}
      <h3>{l.news}</h3>
      {notices.map((row, i) => {
        const error = noticeIssue(row);
        return (
          <fieldset className="notice-editor" key={i}>
            <legend>
              {l[row.kind]} · {l[noticeState(row, now)]}
            </legend>
            <Translation
              label={l.title}
              value={row.title}
              required
              set={(v) => edit(row, () => (row.title = v!))}
            />
            <Translation
              multiline
              label={l.terms}
              value={row.terms}
              required
              set={(v) => edit(row, () => (row.terms = v!))}
            />
            <div className="pair">
              {(['start', 'end'] as const).map((key) => (
                <label key={key}>
                  {key === 'start' ? l.starts : l.ends} · {t.zone}
                  <input
                    type="datetime-local"
                    required
                    value={row[key]}
                    onChange={(e) =>
                      edit(row, () => (row[key] = e.target.value))
                    }
                  />
                </label>
              ))}
            </div>
            {error && <p role="alert">{l[error]}</p>}
            {!row.cancelled &&
              evidence(
                row,
                !!error ||
                  !row.title.original.trim() ||
                  !row.terms.original.trim(),
              )}
            <div className="calendar-buttons">
              <button
                type="button"
                className="secondary"
                disabled={!row.cancelled && !row.reference.trim()}
                onClick={() =>
                  edit(row, () => (row.cancelled = !row.cancelled))
                }
              >
                {row.cancelled ? l.restore : l.cancel}
              </button>
              {remove(() => notices.splice(i, 1))}
            </div>
          </fieldset>
        );
      })}
      {notices.length < 40 && (
        <div className="calendar-buttons">
          {(['offer', 'event'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className="secondary"
              data-calendar-add={kind}
              onClick={() =>
                add(() =>
                  notices.push({
                    kind,
                    title: text(),
                    terms: text(),
                    start: tomorrow + 'T12:00',
                    end: tomorrow + 'T14:00',
                    reference: '',
                    checkedAt: null,
                    cancelled: false,
                  }),
                )
              }
            >
              <Plus />
              {l[kind]}
            </button>
          ))}
        </div>
      )}
      <h3>{l.weekly}</h3>
    </div>
  );
}
export function CalendarPreview({ value }: { value: CalendarDraft }) {
  const { lang } = useCopy(),
    l = calendarLabels[lang];
  const now = Date.now(),
    issue = calendarIssue(value.overrides);
  return (
    <div className="calendar-preview">
      {issue ? (
        <p role="alert">{l[issue]}</p>
      ) : (
        <SpecialHours days={value.overrides} now={now} preview />
      )}
      <Notices items={value.notices} now={now} preview />
    </div>
  );
}
