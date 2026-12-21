import { remember } from './personal';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronRight,
  MapPinPlus,
  MessageSquareText,
  PenLine,
  Send,
  X,
} from 'lucide-react';
import {
  parsePrice,
  type PlaceDetail,
  type Menu,
} from '@underlocal/contracts/fynway';
import {
  correctionFields,
  suggestion,
  type Suggestion,
} from '@underlocal/contracts/suggestions';
import { useSuggestions, label } from '../Suggestions';
import { useCopy } from './locale';
import './report.css';

type Item = Menu['sections'][number]['items'][number];
type Props = { place?: PlaceDetail; item?: Item };
export function Report(props: Props) {
  const { lang, t, price } = useCopy();
  const [open, set] = useState(false);
  const enabled = useSuggestions();
  if (!enabled) return null;
  const { place, item } = props;
  const uk = lang === 'uk';
  const title = item
    ? uk
      ? 'Уточнити ціну'
      : 'Report a price'
    : place
      ? uk
        ? 'Повідомити про помилку'
        : 'Report an error'
      : uk
        ? 'Запропонувати заклад'
        : 'Suggest a place';
  return (
    <>
      {item ? (
        <button
          className="report-price"
          onClick={() => set(true)}
          aria-label={
            title +
            ' · ' +
            (item.name.lang === lang
              ? item.name.original
              : (item.name.translation ?? item.name.original)) +
            ' · ' +
            (item.priceMinor === null ? t.noPrice : price(item.priceMinor))
          }
          title={title}
        >
          <strong>
            {item.priceMinor === null
              ? uk
                ? 'Без ціни'
                : 'No price'
              : price(item.priceMinor)}
          </strong>
          <PenLine size={15} />
        </button>
      ) : (
        <button
          className={place ? 'report-place' : 'settings-row report-new'}
          onClick={() => set(true)}
        >
          {place ? <MessageSquareText /> : <MapPinPlus />}
          <span>{title}</span>
          <ChevronRight />
        </button>
      )}
      {open &&
        createPortal(
          <Form {...props} title={title} dismiss={() => set(false)} />,
          document.body,
        )}
    </>
  );
}

function Form({
  place,
  item,
  title,
  dismiss,
}: Props & { title: string; dismiss: () => void }) {
  const { lang, t, price } = useCopy();
  const w = (a: string, b: string) => (lang === 'uk' ? a : b);
  const local = (v: PlaceDetail['name']) =>
    v.lang === lang ? v.original : (v.translation ?? v.original);
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const [field, choose] = useState<Suggestion['field']>(
    item ? 'price' : place ? 'hours' : 'place',
  );
  const [note, write] = useState('');
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, fail] = useState('');
  const [stale, markStale] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (sent) result.current?.focus();
  }, [sent]);
  const invalid = w(
    'Перевірте текст. Без посилань, телефонів і персональних даних. Щонайменше два символи в заповнених полях.',
    'Use at least two characters per field. Leave out links, phone numbers and personal details.',
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || stale) return;
    fail('');
    const priceMinor = amount.trim() ? parsePrice(amount) : null;
    if (
      item &&
      amount.trim() &&
      (!priceMinor || priceMinor === item.priceMinor)
    ) {
      fail(
        w(
          'Вкажіть іншу ціну, наприклад 245 або 245,50.',
          'Enter a different price, for example 245 or 245.50.',
        ),
      );
      return;
    }
    if (item && !amount.trim() && !note.trim()) {
      fail(
        w(
          'Вкажіть нову ціну або опишіть, що змінилося.',
          'Enter a new price or describe the change.',
        ),
      );
      return;
    }
    const data = suggestion.safeParse({
      field,
      note: note.trim() || undefined,
      ...(place
        ? {
            kind: 'correction',
            placeId: place.id,
            revisionId: place.revisionId,
            ...(item ? { itemId: item.id, priceMinor } : {}),
          }
        : { kind: 'new', name, address, lang }),
    });
    if (!data.success) {
      fail(invalid);
      return;
    }
    setBusy(true);
    try {
      const r = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data.data),
        signal: AbortSignal.timeout(12000),
      });
      if (r.status === 202 && (await r.json()).data?.received === true) {
        setSent(true);
        void remember({ place: place?.id ?? null });
        return;
      }
      if (r.status === 409 || r.status === 404) {
        markStale(true);
        fail(
          w(
            'Дані змінилися або прийом звернень призупинено. Закрийте форму й відкрийте сторінку знову.',
            'Details changed or submissions are paused. Close this form and reopen the page.',
          ),
        );
        return;
      }
      if (r.status === 429) {
        fail(
          w(
            'Забагато звернень. Повторіть за хвилину.',
            'Too many reports. Try again in a minute.',
          ),
        );
        return;
      }
      if (r.status === 422) {
        fail(invalid);
        return;
      }
      throw Error();
    } catch {
      fail(
        w(
          'Не отримали підтвердження. Перевірте з’єднання та повторіть.',
          'No confirmation. Check your connection and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="fy-report"
      aria-labelledby="report-heading"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === dialog.current) dismiss();
      }}
    >
      <div className="report-inner">
        <header>
          <h2 id="report-heading">{title}</h2>
          <button type="button" aria-label={t.close} onClick={dismiss}>
            <X />
          </button>
        </header>
        {sent ? (
          <div className="receipt">
            <Check />
            <h3 ref={result} tabIndex={-1}>
              {w('Дякуємо за підказку!', 'Thanks for the tip!')}
            </h3>
            <p>
              {w(
                'Ми отримали звернення. Команда перевірить дані перед публікацією.',
                'Our team will check the details before anything changes on the map.',
              )}
            </p>
            <button className="primary" onClick={dismiss}>
              {w('Готово', 'Done')}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} aria-busy={busy} autoComplete="off">
            {place && (
              <div className="report-context">
                <b>{local(item?.name ?? place.name)}</b>
                <span>{item ? local(place.name) : local(place.address)}</span>
                {item && (
                  <span>
                    {w('У меню', 'Listed price')} ·{' '}
                    <b>
                      {item.priceMinor === null
                        ? t.noPrice
                        : price(item.priceMinor)}
                    </b>
                  </span>
                )}
              </div>
            )}
            {item ? (
              <label>
                {w('Нова ціна, грн', 'New price, UAH')}
                <input
                  name="price"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={12}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={w('Якщо відома', 'If known')}
                />
              </label>
            ) : (
              <fieldset>
                <legend>
                  {place
                    ? w('Що змінилося?', 'What changed?')
                    : w('Що додати на карту?', 'What should we add?')}
                </legend>
                {(place
                  ? correctionFields
                  : (['place', 'branch'] as const)
                ).map((k) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={k === field}
                    onClick={() => choose(k)}
                  >
                    {label(k, lang)}
                  </button>
                ))}
              </fieldset>
            )}
            {!place && (
              <>
                <label>
                  {w('Назва закладу', 'Place name')}
                  <input
                    name="place"
                    maxLength={140}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  {w('Адреса в Житомирі', 'Address in Zhytomyr')}
                  <input
                    name="address"
                    maxLength={240}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </label>
              </>
            )}
            <label>
              <span>
                {place && !item
                  ? w('Що варто перевірити?', 'What should we check?')
                  : w('Коментар', 'Comment')}
                <small>{note.length} / 500</small>
              </span>
              <textarea
                rows={3}
                required={!!place && !item}
                maxLength={500}
                placeholder={
                  item
                    ? w(
                        'Де й коли бачили нову ціну?',
                        'Where and when did you see this price?',
                      )
                    : place
                      ? w('Опишіть зміни', 'Describe the change')
                      : w(
                          'Наприклад, де знайти вхід',
                          'For example, where to find the entrance',
                        )
                }
                name="note"
                value={note}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <p>
              {w(
                'Без контактів і посилань. Команда перевірить дані до публікації. Звернення зберігаємо 30 днів.',
                'No contacts or links. We check details before publishing and keep reports for 30 days.',
              )}
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="primary" type="submit" disabled={busy || stale}>
              <Send size={18} />
              {busy ? w('Надсилаємо…', 'Sending…') : w('Надіслати', 'Send')}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}
