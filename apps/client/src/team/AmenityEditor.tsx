import {
  amenityKeys,
  amenityScope,
  amenityValue,
  type AmenityState,
} from '@underlocal/contracts/fynway';
import type { VenueChecks } from '@underlocal/contracts/editor';
import { amenityLabels, amenityGroups } from '../amenityLabels';
import { useCopy } from '../prototype/locale';
import './amenityEditor.css';

export function AmenityEditor({
  value = {},
  change,
}: {
  value?: VenueChecks;
  change: (v: VenueChecks) => void;
}) {
  const { lang, date } = useCopy(),
    l = amenityLabels[lang];
  return (
    <fieldset className="venue-checks">
      <legend>{l.title}</legend>
      <p>{l.editor}</p>
      {amenityKeys.map((k) => {
        const record = value[k];
        const label = amenityGroups.find((group) =>
          group.ids.some((id) => id === k),
        )![lang];
        const now = () => new Date().toISOString();
        const set = (v: VenueChecks[typeof k]) => {
          const next = { ...value };
          if (v) next[k] = v;
          else delete next[k];
          change(next);
        };
        return (
          <details key={k}>
            <summary>
              {l.names[k]} <span>{l.states[amenityValue(record)]}</span>
            </summary>
            <div className="venue-entry">
              <p>
                {label}
                {k === 'generator'
                  ? ' · ' + l.energy
                  : k === 'stepFree' || k === 'ramp'
                    ? ' · ' + l.access
                    : ''}
              </p>
              {!record ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    set({
                      scope: amenityScope[k],
                      state: 'unknown',
                      reference: '',
                      checkedAt: now(),
                    })
                  }
                >
                  {l.add}
                </button>
              ) : (
                <>
                  <label>
                    {l.names[k]}
                    <select
                      value={record.state}
                      onChange={(e) =>
                        set({
                          ...record,
                          state: e.target.value as AmenityState,
                        })
                      }
                    >
                      {(['unknown', 'yes', 'no'] as const).map((v) => (
                        <option key={v} value={v}>
                          {l.states[v]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l.source}
                    <input
                      type="text"
                      maxLength={300}
                      value={record.reference}
                      onChange={(e) =>
                        set({ ...record, reference: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    {l.checked} (UTC)
                    <input
                      type="date"
                      max={now().slice(0, 10)}
                      value={record.checkedAt.slice(0, 10)}
                      onChange={(e) => {
                        if (e.target.value)
                          set({
                            ...record,
                            checkedAt: e.target.value + 'T00:00:00.000Z',
                          });
                      }}
                    />
                  </label>
                  <label>
                    {l.valid} (UTC) ·{' '}
                    {lang === 'uk' ? 'необов’язково' : 'optional'}
                    <input
                      type="date"
                      min={record.checkedAt.slice(0, 10)}
                      value={record.validUntil?.slice(0, 10) ?? ''}
                      onChange={(e) =>
                        set({
                          ...record,
                          validUntil: e.target.value
                            ? e.target.value + 'T23:59:59.999Z'
                            : undefined,
                        })
                      }
                    />
                  </label>
                  <p>
                    {lang === 'uk'
                      ? 'Після зміни значення чи джерела підтвердьте перевірку.'
                      : 'Confirm the review after changing the value or source.'}
                  </p>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => set({ ...record, checkedAt: now() })}
                  >
                    {l.review}
                  </button>
                  <small aria-live="polite">
                    {l.checked} · {date(record.checkedAt)} ·{' '}
                    {new Date(record.checkedAt).toLocaleTimeString(
                      lang === 'uk' ? 'uk-UA' : 'en-GB',
                    )}
                  </small>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => set(undefined)}
                  >
                    {l.remove}
                  </button>
                </>
              )}
            </div>
          </details>
        );
      })}
    </fieldset>
  );
}
