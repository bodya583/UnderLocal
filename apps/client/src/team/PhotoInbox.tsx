import { useEffect, useRef, useState } from 'react';
import { Camera, Check, ImageOff, Upload } from 'lucide-react';
import type { PhotoEntry, Draft } from '@underlocal/contracts/editor';
import { useCopy } from '../prototype/locale';
import { request, type Session } from './request';
import './photos.css';

type Props = {
  place: string;
  session: Session;
  menu: NonNullable<Draft['menu']>;
  ids: string[];
  change: (v: string[]) => void;
};
type Action = 'approve' | 'revoke' | 'reject';
function useLabels() {
  const { lang } = useCopy();
  return (uk: string, en: string) => (lang === 'uk' ? uk : en);
}
function Review({ approve }: { approve: (data: unknown) => void }) {
  const w = useLabels();
  const [rights, source] = useState(''),
    [original, describe] = useState(''),
    [translation, translate] = useState('');
  const [lang, language] = useState('uk'),
    [confirmed, confirm] = useState(false),
    [verified, verify] = useState(false);
  const ready =
    rights.trim().length >= 6 &&
    original.trim().length >= 6 &&
    confirmed &&
    (!translation.trim() || verified);
  return (
    <div
      className="photo-review"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement)
          e.preventDefault();
      }}
    >
      <label>
        {w('Джерело та підстава для використання', 'Source and usage rights')}
        <input
          maxLength={300}
          value={rights}
          onChange={(e) => {
            source(e.target.value);
            confirm(false);
          }}
        />
      </label>
      <label>
        {w('Мова опису', 'Description language')}
        <select
          value={lang}
          onChange={(e) => {
            language(e.target.value);
            verify(false);
          }}
        >
          <option value="uk">Українська</option>
          <option value="en">English</option>
        </select>
      </label>
      <label>
        {w('Що видно на фото?', 'What is in the photo?')}
        <input
          value={original}
          maxLength={140}
          onChange={(e) => {
            describe(e.target.value);
            verify(false);
          }}
        />
      </label>
      <label>
        {lang === 'uk'
          ? w('Англійською, за бажанням', 'English, optional')
          : w('Українською, за бажанням', 'Ukrainian, optional')}
        <input
          value={translation}
          maxLength={140}
          onChange={(e) => {
            translate(e.target.value);
            verify(false);
          }}
        />
      </label>
      {translation.trim() && (
        <label className="tick">
          <input
            type="checkbox"
            checked={verified}
            onChange={(e) => verify(e.target.checked)}
          />
          {w('Переклад перевірено', 'Translation reviewed')}
        </label>
      )}
      <label className="tick">
        <input
          checked={confirmed}
          type="checkbox"
          onChange={(e) => confirm(e.target.checked)}
        />
        {w('Підтверджую право на публікацію', 'I confirm the right to publish')}
      </label>
      <button
        type="button"
        className="primary"
        disabled={!ready}
        onClick={() =>
          approve({
            rights: rights.trim(),
            alt: {
              original: original.trim(),
              translation: translation.trim() || null,
              lang,
            },
            confirmed,
            translationReviewed: verified,
          })
        }
      >
        <Check />
        {w('Схвалити', 'Approve')}
      </button>
    </div>
  );
}
function Thumbnail({ asset }: { asset: PhotoEntry }) {
  const [missing, fail] = useState(false);
  const w = useLabels();
  return missing ? (
    <ImageOff aria-label={w('Немає фото', 'No photo')} />
  ) : (
    <img
      src={'/api/team/media/' + asset.id + '/preview'}
      loading="lazy"
      width="80"
      height="80"
      alt={asset.alt?.original ?? w('Завантажене фото', 'Uploaded photo')}
      onError={() => fail(true)}
    />
  );
}
export function PhotoInbox({ place, menu, ids, session, change }: Props) {
  const w = useLabels();
  const [queue, set] = useState<PhotoEntry[]>(),
    [reload, retry] = useState(0),
    [target, choose] = useState('');
  const [status, notify] = useState(''),
    [busy, wait] = useState(false),
    [percent, progress] = useState<number>();
  const xhr = useRef<XMLHttpRequest | null>(null);
  const setIds = useRef(change),
    latest = useRef(ids);
  useEffect(() => {
    setIds.current = change;
    latest.current = ids;
  }, [ids, change]);
  useEffect(() => {
    let active = true;
    request<PhotoEntry[]>('media/' + place)
      .then((r) => {
        if (active) set(r.data);
      })
      .catch(() => {
        if (active) notify('load');
      });
    return () => {
      active = false;
      const req = xhr.current;
      xhr.current = null;
      req?.abort();
    };
  }, [place, reload]);
  const items = menu.sections.flatMap((s) => s.items).filter((i) => i.id);
  const venue = w('Заклад', 'Place');
  const covers = ids.filter((id) =>
    queue?.some((a) => a.id === id && !a.itemId),
  );
  const messages: Record<string, string> = {
    load: w('Не вдалося відкрити чергу.', 'Could not open the queue.'),
    target: w(
      'Страву видалено. Виберіть іншу.',
      'The dish was removed. Choose another one.',
    ),
    bad: w(
      'Перевірте формат і розмір зображення. Спробуйте інший файл.',
      'Check image type and size. Try a different file.',
    ),
    error: w(
      'Не вдалося завершити дію. Перевірте з’єднання й оновіть чергу.',
      'Action failed. Check your connection and refresh the queue.',
    ),
    cancelled: w('Завантаження скасовано.', 'Upload cancelled.'),
    limit: w(
      'У черзі вже 64 фото. Видаліть зайві.',
      '64 photos in the inbox. Remove unused photos first.',
    ),
    invalid: w(
      'Уточніть джерело та опис. Використайте щонайменше два слова без посилань.',
      'Check the source and description. Use at least two words without links.',
    ),
    added: w('Фото в черзі на перевірку.', 'Photo awaiting review.'),
    approve: w(
      'Схвалено. Тепер фото можна додати до чернетки.',
      'Approved. You can now attach this photo to the draft.',
    ),
    reject: w(
      'Фото відхилено. Можна завантажити інший файл.',
      'Photo rejected. You can upload another file.',
    ),
    revoke: w('Доступ до фото закрито.', 'Photo access revoked.'),
    draft: w(
      'Збережіть чернетку й опублікуйте зміни.',
      'Save the draft and publish your changes.',
    ),
  };
  function upload(file: File) {
    if (target && !items.some((i) => i.id === target)) {
      choose('');
      return notify('target');
    }
    if (
      !['image/jpeg', 'image/png'].includes(file.type) ||
      !file.size ||
      file.size > 5 * 1024 * 1024
    )
      return notify('bad');
    if (xhr.current) return;
    const req = new XMLHttpRequest();
    xhr.current = req;
    notify('');
    progress(0);
    req.open(
      'POST',
      '/api/team/media/' +
        place +
        '/upload' +
        (target ? '?item=' + target : ''),
    );
    req.timeout = 30000;
    req.setRequestHeader('X-CSRF-Token', session.csrfToken);
    req.setRequestHeader('Content-Type', file.type);
    req.responseType = 'json';
    req.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.round((e.loaded * 100) / e.total));
    };
    req.onloadend = () => {
      if (xhr.current !== req) return;
      xhr.current = null;
      progress(undefined);
      if (req.status === 201 && req.response?.data) {
        const asset: PhotoEntry = req.response.data;
        set((q) => [asset, ...(q ?? [])]);
        notify('added');
      } else
        notify(
          req.status === 409
            ? 'limit'
            : [413, 415, 422].includes(req.status)
              ? 'bad'
              : 'error',
        );
    };
    req.send(file);
  }
  function cancel() {
    const req = xhr.current;
    xhr.current = null;
    req?.abort();
    progress(undefined);
    notify('cancelled');
    retry((n) => n + 1);
  }
  async function review(a: PhotoEntry, action: Action, data: unknown = {}) {
    if (
      action !== 'approve' &&
      !window.confirm(
        action === 'revoke'
          ? w(
              'Відкликати фото з усіх версій і видалити файл назавжди?',
              'Revoke in all versions and permanently delete this file?',
            )
          : w('Відхилити й видалити цей файл?', 'Reject and delete this file?'),
      )
    )
      return;
    notify('');
    wait(true);
    try {
      const r = await request<PhotoEntry>(
        'media/' + a.id + '/' + action,
        session,
        data,
      );
      set((q) => q?.map((row) => (row.id === a.id ? r.data : row)));
      if (action === 'revoke') {
        if (latest.current.includes(a.id))
          setIds.current(latest.current.filter((k) => k !== a.id));
        if ('BroadcastChannel' in window) {
          const channel = new BroadcastChannel('fynway-photos');
          channel.postMessage(a.id);
          channel.close();
        }
      }
      notify(action);
    } catch (e) {
      notify(
        (e as { code?: string })?.code === 'VALIDATION' ? 'invalid' : 'error',
      );
    } finally {
      wait(false);
    }
  }
  function attach(a: PhotoEntry, first = false) {
    const others = ids.filter(
      (id) =>
        id !== a.id &&
        (!a.itemId ||
          !queue?.some((r) => r.id === id && r.itemId === a.itemId)),
    );
    change(
      first
        ? [a.id, ...others]
        : ids.includes(a.id)
          ? others
          : [...others, a.id],
    );
    notify('draft');
  }
  return (
    <details className="photo-inbox">
      <summary>
        <Camera />
        {w('Фото закладу та страв', 'Place and dish photos')}
        <span>{ids.length}</span>
      </summary>
      <p>
        {w(
          'Лише тестові зображення. Спочатку збережіть страву, щоб вибрати її тут.',
          'Synthetic images only. Save a dish before selecting it here.',
        )}
      </p>
      {queue ? (
        <fieldset disabled={busy}>
          <label>
            {w('Додати фото до', 'Add a photo to')}
            <select
              disabled={percent !== undefined}
              value={target}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">{venue}</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name.original}
                </option>
              ))}
            </select>
          </label>
          <div className="photo-source">
            <label>
              <Upload />
              {w('Вибрати файл', 'Choose file')}
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={percent !== undefined}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) upload(file);
                }}
              />
            </label>
            <small>
              {w(
                'JPEG або PNG · до 5 МБ і 16 Мп',
                'JPEG or PNG · up to 5 MB and 16 MP',
              )}
            </small>
          </div>
          {percent !== undefined && (
            <div className="photo-actions">
              <progress
                max={100}
                value={percent}
                aria-label={w('Завантаження', 'Uploading')}
              />
              {percent === 100 ? w('Обробка…', 'Processing…') : percent + '%'}
              <button type="button" onClick={cancel}>
                {w('Скасувати', 'Cancel')}
              </button>
            </div>
          )}
          {covers.length >= 8 && (
            <small>
              {w(
                'Вибрано 8 фото закладу. Щоб додати нове, зніміть одне з чернетки.',
                'Eight place photos selected. Detach one to add another.',
              )}
            </small>
          )}
          {queue.length === 0 && (
            <small>
              {w('У черзі поки немає фото.', 'Your inbox is empty.')}
            </small>
          )}
          {queue.map((a) => {
            const active = ids.includes(a.id),
              item = items.find((i) => i.id === a.itemId);
            const title = a.itemId
              ? (item?.name.original ?? w('Страву видалено', 'Dish removed'))
              : venue;
            const cover = covers[0] === a.id;
            const replaced =
              a.itemId &&
              queue.some((r) => ids.includes(r.id) && r.itemId === a.itemId);
            if (a.status === 'revoked' || a.status === 'rejected')
              return (
                <small key={a.id}>
                  {title} ·{' '}
                  {a.status === 'rejected'
                    ? w('Відхилено', 'Rejected')
                    : w('Відкликано', 'Revoked')}
                </small>
              );
            return (
              <article key={a.id} className="photo-entry">
                <div>
                  <Thumbnail asset={a} />
                  <div>
                    <strong>{title}</strong>
                    <small>
                      {a.width} × {a.height} ·{' '}
                      {a.status === 'pending'
                        ? w('На перевірці', 'Pending')
                        : cover
                          ? w('Обкладинка', 'Cover')
                          : active
                            ? w('У чернетці', 'Attached')
                            : w('Схвалено', 'Approved')}
                    </small>
                    {a.alt && <span lang={a.alt.lang}>{a.alt.original}</span>}
                  </div>
                </div>
                {a.status === 'pending' ? (
                  <>
                    <Review approve={(body) => review(a, 'approve', body)} />
                    <button
                      type="button"
                      className="remove-photo"
                      onClick={() => review(a, 'reject')}
                    >
                      {w('Відхилити', 'Reject')}
                    </button>
                  </>
                ) : (
                  <>
                    <details>
                      <summary>
                        {w('Джерело та права', 'Source and rights')}
                      </summary>
                      <p>{a.rights}</p>
                      {a.alt?.translation && <p>{a.alt.translation}</p>}
                    </details>
                    <div className="photo-actions">
                      <button
                        type="button"
                        className="secondary"
                        disabled={
                          !active && (a.itemId ? !item : covers.length >= 8)
                        }
                        onClick={() => attach(a)}
                      >
                        {active
                          ? w('Зняти з чернетки', 'Detach')
                          : replaced
                            ? w('Замінити фото', 'Replace photo')
                            : w('До чернетки', 'Attach to draft')}
                      </button>
                      {!a.itemId && active && !cover && (
                        <button type="button" onClick={() => attach(a, true)}>
                          {w('На обкладинку', 'Set as cover')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="remove-photo"
                        onClick={() => review(a, 'revoke')}
                      >
                        {w('Відкликати', 'Revoke')}
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </fieldset>
      ) : (
        !status && <p>{w('Відкриваємо чергу…', 'Opening inbox…')}</p>
      )}
      <div role="status">
        {messages[status]}
        {['error', 'load'].includes(status) && (
          <button
            type="button"
            onClick={() => {
              notify('');
              retry((n) => n + 1);
            }}
          >
            {w('Оновити чергу', 'Refresh inbox')}
          </button>
        )}
      </div>
    </details>
  );
}
