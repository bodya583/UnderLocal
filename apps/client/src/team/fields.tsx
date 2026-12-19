import { CalendarEditor, CalendarPreview } from './CalendarEditor';
import { calendarEnabled } from '../calendarLabels';
import { OrderLinks } from './OrderLinks';
import type { OrderDestination } from '@underlocal/contracts/fynway';
import { PhotoInbox } from './PhotoInbox';
import type { Session } from './request';
import { AmenityEditor } from './AmenityEditor';
import { amenitiesEnabled, showClassic } from '../amenityLabels';
import { DishReview } from './DishReview';
import { dishesEnabled } from '../dishLabels';
import { useEffect, useState, type ReactNode } from 'react';
import {
  categories,
  groups,
  dishGroups,
  options,
  parsePrice,
  type Text,
} from '@underlocal/contracts/fynway';
import type { Draft } from '@underlocal/contracts/editor';
import { ArrowUp, ArrowDown, Trash2, Plus } from 'lucide-react';
import { useCopy } from '../prototype/locale';
export const emptyText = (): Text => ({
  original: '',
  lang: 'uk',
  translation: null,
});
type Media = NonNullable<Draft['photos']>[number];
type Source = NonNullable<Draft['sources']>[number];
export const blankDraft = (): Form => ({
  name: emptyText(),
  address: null,
  point: null,
  description: null,
  kind: null,
  publicPhone: null,
  website: null,
  averageBillMinor: null,
  temporaryClosed: false,
  categoryKeys: [],
  features: [],
  photos: [],
  hours: Array.from({ length: 7 }, (_, i) => ({
    weekday: i + 1,
    state: 'unknown',
    intervals: [],
  })),
  menu: { kind: 'none', photo: null, sections: [] },
  sources: [],
});
export function useWords() {
  const { lang } = useCopy();
  return (uk: string, en: string) => (lang === 'uk' ? uk : en);
}
function Translation({
  label,
  value,
  set,
  required = false,
  multiline = false,
}: {
  label: string;
  value: Text | null;
  multiline?: boolean;
  required?: boolean;
  set: (v: Text | null) => void;
}) {
  const w = useWords();
  const v = value ?? emptyText();
  const Field = multiline ? 'textarea' : 'input';
  return (
    <div className="translation">
      <label>
        {label}
        <Field
          maxLength={multiline ? 360 : undefined}
          required={required}
          value={v.original}
          onChange={(e) =>
            set(
              !e.target.value && !required && !v.translation
                ? null
                : { ...v, original: e.target.value },
            )
          }
        />
      </label>
      <label>
        {w('Оригінал', 'Original')}
        <select
          value={v.lang}
          onChange={(e) =>
            set({ ...v, lang: e.target.value === 'uk' ? 'uk' : 'en' })
          }
        >
          <option value="uk">UA</option>
          <option value="en">EN</option>
        </select>
      </label>
      <label>
        {w('Перевірений переклад', 'Reviewed translation')}
        <Field
          maxLength={multiline ? 360 : undefined}
          value={v.translation ?? ''}
          onChange={(e) => set({ ...v, translation: e.target.value || null })}
        />
      </label>
    </div>
  );
}
function Money({
  label,
  value,
  set,
}: {
  label: string;
  value: number | null;
  set: (n: number | null) => void;
}) {
  const [raw, change] = useState(value === null ? '' : String(value / 100));
  useEffect(() => {
    if (value !== -1 && parsePrice(raw) !== value)
      change(value === null ? '' : String(value / 100));
  }, [value]);
  const w = useWords();
  return (
    <label>
      {label} · {w('грн', 'UAH')}
      <input
        inputMode="decimal"
        value={raw}
        onChange={(e) => {
          const s = e.target.value;
          change(s);
          const n = parsePrice(s);
          e.currentTarget.setCustomValidity(
            s && n === null
              ? w(
                  'Вкажіть суму з точністю до копійки',
                  'Use at most two decimal places',
                )
              : '',
          );
          set(n ?? (s ? -1 : null));
        }}
      />
    </label>
  );
}
function Asset({
  value,
  set,
  menu = false,
}: {
  value: Media | null;
  set: (v: Media | null) => void;
  menu?: boolean;
}) {
  const w = useWords();
  return (
    <div>
      <label>
        {w('Ілюстрація', 'Artwork')}
        <select
          value={value?.assetKey ?? ''}
          onChange={(e) =>
            set(
              e.target.value
                ? { assetKey: e.target.value, alt: emptyText() }
                : null,
            )
          }
        >
          <option value="">{w('Без фото', 'No image')}</option>
          <option value={menu ? 'fixture-menu' : 'fixture-food'}>
            {menu
              ? w('Зразок меню', 'Sample menu')
              : w('Приклад страви', 'Sample dish')}
          </option>
        </select>
      </label>
      {value && (
        <Translation
          label={w('Опис зображення', 'Image description')}
          required
          value={value.alt}
          set={(alt) => set({ ...value, alt: alt! })}
        />
      )}
    </div>
  );
}
function Order({
  i,
  items,
  change,
}: {
  i: number;
  items: unknown[];
  change: (fn: () => void) => void;
}) {
  const w = useWords();
  function swap(j: number) {
    change(() => {
      [items[i], items[j]] = [items[j], items[i]];
    });
  }
  return (
    <div className="order">
      <button
        type="button"
        disabled={!i}
        aria-label={w('Вгору', 'Move up')}
        onClick={() => swap(i - 1)}
      >
        <ArrowUp />
      </button>
      <button
        type="button"
        disabled={i === items.length - 1}
        aria-label={w('Вниз', 'Move down')}
        onClick={() => swap(i + 1)}
      >
        <ArrowDown />
      </button>
      <button
        type="button"
        aria-label={w('Видалити', 'Remove')}
        onClick={() => change(() => items.splice(i, 1))}
      >
        <Trash2 />
      </button>
    </div>
  );
}
export type Form = Required<
  Omit<Draft, 'amenities' | 'photoIds' | 'orderLinks' | 'calendar'>
> &
  Pick<Draft, 'amenities' | 'photoIds' | 'orderLinks' | 'calendar'>;
export function Fields({
  value,
  onChange,
  tab,
  owner = false,
  session,
  placeId,
  orderOptions,
  demo,
}: {
  value: Form;
  onChange: (v: Form) => void;
  tab: number;
  owner?: boolean;
  session?: Session;
  placeId?: string;
  orderOptions?: OrderDestination[];
  demo: boolean;
}) {
  const { lang, t, price } = useCopy();
  const w = useWords();
  const inbox =
    demo &&
    !owner &&
    !!session &&
    !!document.querySelector('meta[name="fynway-media"][content="1"]');
  const d = structuredClone(value);
  const save = (fn: () => void) => {
    fn();
    onChange(d);
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    save(() => (d[k] = v));
  const plus = (label: string, fn: () => void) => (
    <button type="button" className="secondary" onClick={() => save(fn)}>
      <Plus />
      {label}
    </button>
  );
  const translation = (
    key: 'name' | 'address' | 'kind' | 'description',
    label: string,
  ) => (
    <Translation
      label={label}
      value={d[key]}
      required={key === 'name'}
      set={(v) => set(key, v!)}
    />
  );
  const check = (label: string, v: boolean, fn: (next: boolean) => void) => (
    <label className="tick">
      <input
        type="checkbox"
        checked={v}
        onChange={(e) => save(() => fn(e.target.checked))}
      />
      {label}
    </label>
  );
  const block = (n: number, children: ReactNode) =>
    owner && tab !== n ? null : (
      <section hidden={tab !== n} className="entry" data-tab={n}>
        {children}
      </section>
    );
  const menu = d.menu;
  const interval = () => ({
    start: '09:00',
    end: '18:00',
    endDayOffset: 0 as const,
  });
  const item = () => ({
    name: emptyText(),
    description: null,
    priceMinor: null,
    portion: null,
    photo: null,
  });
  const section = () => ({ title: emptyText(), items: [item()] });
  const scopes = {
    profile: w('Профіль', 'Profile'),
    bill: t.bill,
    hours: t.schedule,
    menu: t.menu,
  };
  return (
    <>
      {block(
        0,
        <>
          {translation('name', w('Назва закладу', 'Place name'))}
          {translation('kind', w('Тип закладу', 'Venue type'))}
          {translation('address', w('Адреса', 'Address'))}
          <div className="pair">
            {(['lat', 'lng'] as const).map((key) => (
              <label key={key}>
                {key === 'lat'
                  ? w('Широта', 'Latitude')
                  : w('Довгота', 'Longitude')}
                <input
                  type="number"
                  step="any"
                  min={key === 'lat' ? -90 : -180}
                  max={key === 'lat' ? 90 : 180}
                  value={d.point?.[key] ?? ''}
                  onChange={(e) => {
                    const point = {
                      ...d.point,
                      [key]:
                        e.target.value === ''
                          ? undefined
                          : Number(e.target.value),
                    };
                    set(
                      'point',
                      point.lat == null && point.lng == null
                        ? null
                        : (point as Form['point']),
                    );
                  }}
                />
              </label>
            ))}
          </div>
          <fieldset>
            <legend>{w('Що пропонує заклад', 'Food and drink')}</legend>
            {categories.map((c) => (
              <div key={c.key}>
                {check(
                  c.label[lang],
                  d.categoryKeys.includes(c.key),
                  (active) => {
                    d.categoryKeys = active
                      ? [...d.categoryKeys, c.key]
                      : d.categoryKeys.filter((k) => k !== c.key);
                  },
                )}
              </div>
            ))}
          </fieldset>
          {demo && !owner && amenitiesEnabled && (
            <AmenityEditor
              value={d.amenities}
              change={(v) => set('amenities', v)}
            />
          )}
          <fieldset className="feature-editor">
            <legend>{w('Особливості закладу', 'Place features')}</legend>
            <p>
              {w(
                'Позначте лише підтверджені варіанти з меню та послуги.',
                'Select only confirmed menu options and services.',
              )}
            </p>
            {groups
              .filter((g) => g.id !== 'ingredients')
              .map((g) => (
                <details key={g.id}>
                  <summary>
                    {g[lang]} ·{' '}
                    {
                      g.options.filter(
                        (o) =>
                          showClassic(o.key) && d.features?.includes(o.key),
                      ).length
                    }
                  </summary>
                  {g.options
                    .filter((o) => showClassic(o.key))
                    .map((o) => (
                      <div key={o.key}>
                        {check(
                          o[lang],
                          d.features?.includes(o.key) ?? false,
                          (yes) => {
                            const keys = d.features ?? [];
                            d.features = yes
                              ? [...keys, o.key]
                              : keys.filter((k) => k !== o.key);
                          },
                        )}
                      </div>
                    ))}
                </details>
              ))}
          </fieldset>
          <Money
            label={t.bill}
            value={d.averageBillMinor}
            set={(v) => set('averageBillMinor', v)}
          />
          {translation('description', w('Опис', 'Description'))}
          <div className="pair">
            {(['publicPhone', 'website'] as const).map((k) => (
              <label key={k}>
                {k === 'publicPhone'
                  ? w('Публічний телефон', 'Public phone')
                  : t.siteLink}
                <input
                  type={k === 'publicPhone' ? 'tel' : 'url'}
                  value={d[k] ?? ''}
                  onChange={(e) => set(k, e.target.value || null)}
                />
              </label>
            ))}
          </div>
          {inbox &&
            session &&
            (placeId ? (
              <PhotoInbox
                key={placeId}
                place={placeId}
                session={session}
                menu={d.menu}
                ids={d.photoIds ?? []}
                change={(ids) => set('photoIds', ids)}
              />
            ) : (
              <p>
                {w(
                  'Збережіть заклад, щоб додати фотографії.',
                  'Save this place to add photos.',
                )}
              </p>
            ))}
          {demo &&
            d.photos.map((a, i) => (
              <div key={i}>
                <Asset
                  value={a}
                  set={(v) =>
                    save(() => (v ? (d.photos[i] = v) : d.photos.splice(i, 1)))
                  }
                />
                <Order i={i} items={d.photos} change={save} />
              </div>
            ))}
          {demo &&
            !inbox &&
            d.photos.length < 8 &&
            plus(w('Додати фото', 'Add photo'), () =>
              d.photos.push({ assetKey: 'fixture-food', alt: emptyText() }),
            )}
        </>,
      )}
      {block(
        1,
        <>
          {check(
            t.temporary,
            d.temporaryClosed,
            (v) => (d.temporaryClosed = v),
          )}
          {calendarEnabled && !owner && demo && (
            <CalendarEditor
              value={d.calendar ?? { overrides: [], notices: [] }}
              hours={d.hours}
              change={(next) => set('calendar', next)}
              Translation={Translation}
            />
          )}
          {d.hours.map((day) => (
            <fieldset key={day.weekday}>
              <legend>
                {new Date(
                  Date.UTC(2026, 0, 4 + day.weekday),
                ).toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-GB', {
                  weekday: 'long',
                  timeZone: 'UTC',
                })}
              </legend>
              <select
                aria-label={t.schedule}
                value={day.state}
                onChange={(e) =>
                  save(() => {
                    day.state = e.target.value as typeof day.state;
                    day.intervals =
                      day.state === 'intervals' ? [interval()] : [];
                  })
                }
              >
                <option value="unknown">{t.hourShort}</option>
                <option value="closed">{t.closed}</option>
                <option value="intervals">
                  {w('За графіком', 'Scheduled')}
                </option>
              </select>
              {day.intervals.map((slot, i) => (
                <div key={i} className="slot">
                  <div className="pair">
                    {(['start', 'end'] as const).map((k) => (
                      <label key={k}>
                        {k === 'start' ? w('Від', 'From') : w('До', 'Until')}
                        <input
                          type="time"
                          required
                          value={slot[k]}
                          onChange={(e) =>
                            save(() => (slot[k] = e.target.value))
                          }
                        />
                      </label>
                    ))}
                  </div>
                  {check(
                    t.nextDay,
                    !!slot.endDayOffset,
                    (v) => (slot.endDayOffset = v ? 1 : 0),
                  )}
                  {day.intervals.length > 1 && (
                    <Order items={day.intervals} i={i} change={save} />
                  )}
                </div>
              ))}
              {day.intervals.length > 0 &&
                day.intervals.length < 8 &&
                plus(w('Ще один інтервал', 'Add interval'), () =>
                  day.intervals.push(interval()),
                )}
            </fieldset>
          ))}
        </>,
      )}
      {block(
        2,
        <>
          <label>
            {t.menu}
            <select
              value={menu.kind}
              onChange={(e) =>
                set('menu', {
                  kind: e.target.value as typeof menu.kind,
                  photo:
                    e.target.value === 'photo'
                      ? { assetKey: 'fixture-menu', alt: emptyText() }
                      : null,
                  sections: e.target.value === 'structured' ? [section()] : [],
                })
              }
            >
              <option value="none">{t.noMenu}</option>
              <option value="structured">
                {w('Розділи та страви', 'Sections and dishes')}
              </option>
              {demo && <option value="photo">{t.image}</option>}
            </select>
          </label>
          {!owner && orderOptions && menu.kind !== 'none' && (
            <OrderLinks
              options={orderOptions}
              value={d.orderLinks ?? []}
              change={(v) => set('orderLinks', v)}
            />
          )}
          {menu.kind === 'photo' && (
            <Asset
              menu
              value={menu.photo}
              set={(v) =>
                save(() => {
                  menu.photo = v;
                  if (!v) menu.kind = 'none';
                })
              }
            />
          )}
          {menu.sections.map((s, i) => (
            <fieldset key={s.id ?? i}>
              <legend>
                {w('Розділ', 'Section')} {i + 1}
              </legend>
              <Order i={i} items={menu.sections} change={save} />
              <Translation
                label={w('Назва розділу', 'Section title')}
                value={s.title}
                required
                set={(v) => save(() => (s.title = v!))}
              />
              {s.items.map((it, j) => (
                <div key={it.id ?? j} className="dish">
                  <Order i={j} items={s.items} change={save} />
                  <Translation
                    required
                    label={w('Страва', 'Dish')}
                    value={it.name}
                    set={(v) => save(() => (it.name = v!))}
                  />
                  <Translation
                    label={w('Порція', 'Portion')}
                    value={it.portion}
                    set={(v) => save(() => (it.portion = v))}
                  />
                  <Translation
                    label={w('Опис', 'Description')}
                    value={it.description}
                    set={(v) => save(() => (it.description = v))}
                  />
                  <details className="feature-editor">
                    <summary>
                      {w('Склад і позначки страви', 'Ingredients & item tags')}{' '}
                      · {it.features?.length ?? 0}
                    </summary>
                    <p>
                      {w(
                        'Позначайте лише підтверджений склад цього варіанта. Різні рецепти додавайте окремими позиціями.',
                        'Tag only confirmed ingredients of this variant. Add different recipes as separate items.',
                      )}
                    </p>
                    {dishGroups.map((g) => (
                      <details key={g.id}>
                        <summary>{g[lang]}</summary>
                        {g.options.map((o) => (
                          <div key={o.key}>
                            {check(
                              o[lang],
                              it.features?.includes(o.key) ?? false,
                              (yes) => {
                                const keys = it.features ?? [];
                                it.features = yes
                                  ? [...keys, o.key]
                                  : keys.filter((k) => k !== o.key);
                              },
                            )}
                          </div>
                        ))}
                      </details>
                    ))}
                  </details>
                  {demo && !owner && dishesEnabled && (
                    <DishReview
                      value={it.verification}
                      change={(v) =>
                        save(() => {
                          if (v) it.verification = v;
                          else delete it.verification;
                        })
                      }
                    />
                  )}
                  <Money
                    label={w('Ціна', 'Price')}
                    value={it.priceMinor}
                    set={(v) => save(() => (it.priceMinor = v))}
                  />
                  {demo && (!inbox || it.photo) && (
                    <Asset
                      value={it.photo}
                      set={(v) => save(() => (it.photo = v))}
                    />
                  )}
                </div>
              ))}
              {plus(w('Додати страву', 'Add dish'), () => s.items.push(item()))}
            </fieldset>
          ))}
          {menu.kind === 'structured' &&
            plus(w('Додати розділ', 'Add section'), () =>
              menu.sections.push(section()),
            )}
        </>,
      )}
      {!owner &&
        block(
          3,
          <>
            <p>
              {w(
                'Перевірте, що точка існує, пропонує їжу чи каву, адреса й позначка точні, контакт публічний. Звірте переклади, безкоштовні позиції, цілодобові зміни та можливі дублікати. Після перенесення збережіть адресу, тоді перевірте її повторно.',
                'Check existence, food or coffee, address, pin, public contact, translations, free items, full-day hours and duplicates. Save a moved location before reviewing it again.',
              )}
            </p>
            {(Object.keys(scopes) as Source['scope'][]).map((scope) => {
              const s = d.sources.find((s) => s.scope === scope);
              return (
                <fieldset key={scope}>
                  <legend>{scopes[scope]}</legend>
                  {!s ? (
                    plus(w('Вказати джерело', 'Add evidence'), () =>
                      d.sources.push({
                        scope,
                        kind: demo ? 'synthetic' : 'field',
                        reference: '',
                        checkedAt: null,
                        mediaPermission: false,
                      }),
                    )
                  ) : (
                    <>
                      <label>
                        {w('Джерело', 'Source')}
                        <select
                          disabled={demo}
                          value={s.kind}
                          onChange={(e) =>
                            save(
                              () => (s.kind = e.target.value as Source['kind']),
                            )
                          }
                        >
                          {demo ? (
                            <option value="synthetic">
                              {w('Зразок', 'Sample')}
                            </option>
                          ) : (
                            <>
                              <option value="field">
                                {w('На місці', 'On site')}
                              </option>
                              <option value="owner">
                                {w('Власник', 'Owner')}
                              </option>
                              <option value="permitted">
                                {w(
                                  'Дозволені матеріали',
                                  'Permitted materials',
                                )}
                              </option>
                            </>
                          )}
                        </select>
                      </label>
                      <label>
                        {w('Приватна примітка', 'Private reference')}
                        <input
                          required
                          value={s.reference}
                          onChange={(e) =>
                            save(() => (s.reference = e.target.value))
                          }
                        />
                      </label>
                      {check(
                        w('Є дозвіл на зображення', 'Image use allowed'),
                        s.mediaPermission,
                        (v) => (s.mediaPermission = v),
                      )}
                      {check(
                        w('Перевірено особисто', 'Personally reviewed'),
                        !!s.checkedAt,
                        (v) =>
                          (s.checkedAt = v ? new Date().toISOString() : null),
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          set(
                            'sources',
                            d.sources.filter((v) => v !== s),
                          )
                        }
                      >
                        {w('Прибрати джерело', 'Remove evidence')}
                      </button>
                    </>
                  )}
                </fieldset>
              );
            })}
          </>,
        )}
      {block(
        4,
        <>
          <h2>{d.name.original}</h2>
          <p>{d.address?.original}</p>
          <p>{d.description?.original}</p>
          <p>
            {options
              .filter((o) => showClassic(o.key) && d.features?.includes(o.key))
              .map((o) => o[lang])
              .join(' · ')}
          </p>
          <p>
            {d.averageBillMinor ? price(d.averageBillMinor) : t.unknownBill}
          </p>
          {calendarEnabled && !owner && d.calendar && (
            <CalendarPreview value={d.calendar} />
          )}
          <h3>{t.menu}</h3>
          {menu.kind === 'none' && <p>{t.noMenu}</p>}
          {menu.sections.map((s, i) => (
            <div key={i}>
              <h3>{s.title.original}</h3>
              {s.items.map((it, j) => (
                <p key={j}>
                  {it.name.original} ·{' '}
                  {it.priceMinor === null ? t.noPrice : price(it.priceMinor)}
                </p>
              ))}
            </div>
          ))}
        </>,
      )}
    </>
  );
}
