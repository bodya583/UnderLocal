import { reviewAnchor } from './history';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Flag, MessageSquarePlus, RefreshCw } from 'lucide-react';
import {
  publicReviews,
  myReview,
  reviewThreshold,
  reviewPageSize,
  reviewAction,
  type Review,
  type OwnReview,
  type ReviewAction,
} from '@underlocal/contracts/reviews';
import { ReasonSelect, ReviewText, useReviewWords } from '../reviewControls';
import { useCopy } from './locale';
import { guestRequest, guestView, useGuest } from './guest';
import { read } from './catalogue';

type Feed = ReturnType<typeof publicReviews.parse>['data'];
type Editor = 'submit' | 'edit' | 'appeal' | 'remove';
const target = (r: Review) => ({ id: r.id, revision: r.revision });

export default function Reviews({ place }: { place: string }) {
  const { account, available } = useGuest();
  return (
    <ReviewSection
      key={account?.member ?? 'anon'}
      place={place}
      member={account?.member}
      csrf={account?.csrf}
      available={available}
    />
  );
}

function ReviewSection({
  place,
  member,
  csrf,
  available,
}: {
  place: string;
  member?: string;
  csrf?: string;
  available: boolean;
}) {
  const { w, reasons, labels, error, title, refresh } = useReviewWords();
  const { lang, t } = useCopy();
  const [feed, setFeed] = useState<Feed>();
  const [own, setOwn] = useState<OwnReview | null>();
  const [page, setPage] = useState(1);
  const [epoch, reload] = useState(0);
  const [editor, edit] = useState<Editor>();
  const [photo, setPhoto] = useState<string | null>();
  const [report, flag] = useState<string>();
  const [saving, save] = useState(false);
  const [failure, fail] = useState('');
  const [notice, notify] = useState('');
  const [unavailable, failed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (
      new URLSearchParams(location.search).get('tab') === 'reviews' ||
      reviewAnchor === '#reviews-' + place
    ) {
      heading.current?.scrollIntoView({ block: 'start' });
      heading.current?.focus({ preventScroll: true });
    }
  }, [place]);
  const path = 'reviews/' + place;
  const reset = () => {
    setPhoto(undefined);
    edit(undefined);
    flag(undefined);
    fail('');
    notify('');
  };
  const focus = () => heading.current?.focus({ preventScroll: true });
  function update(next = 1) {
    reset();
    setPage(next);
    reload((n) => n + 1);
    focus();
  }
  useEffect(() => {
    const controller = new AbortController();
    const current = () => !controller.signal.aborted;
    setFeed(undefined);
    setOwn(undefined);
    failed(false);
    read(
      'places/' + place + '/reviews?page=' + page,
      publicReviews,
      controller.signal,
    )
      .then(({ data }) => {
        if (current()) {
          if (!data.items.length && page > 1) setPage(1);
          else setFeed(data);
        }
      })
      .catch(() => {
        if (current()) failed(true);
      });
    if (member)
      guestRequest(path)
        .then((data) => {
          const mine = myReview.parse(data);
          if (mine.member !== member) throw Error('SESSION_EXPIRED');
          if (current()) setOwn(mine.review);
        })
        .catch((e) => {
          if (current()) fail(error(e.message));
        });
    return () => controller.abort();
  }, [place, page, epoch, member, csrf]);
  async function send(payload: ReviewAction) {
    fail('');
    notify('');
    save(true);
    try {
      const result = myReview.parse(await guestRequest(path, payload, csrf));
      if (result.member !== member) throw Error('SESSION_EXPIRED');
      window.dispatchEvent(new Event('fynway:reviews'));
      update();
      notify(
        payload.action === 'report'
          ? w('Скаргу надіслано модератору.', 'Report sent to a moderator.')
          : payload.action === 'remove'
            ? w('Відгук видалено.', 'Review removed.')
            : payload.action === 'appeal'
              ? w(
                  'Звернення передано іншому модератору.',
                  'Appeal sent to a different moderator.',
                )
              : w(
                  'Відгук надіслано на перевірку.',
                  'Review submitted for moderation.',
                ),
      );
    } catch (e) {
      fail(error((e as Error).message));
    } finally {
      save(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>, item?: Review) {
    event.preventDefault();
    if (saving) return;
    const input = new FormData(event.currentTarget);
    const body = reviewAction.safeParse(
      item
        ? { action: 'report', ...target(item), reason: input.get('reason') }
        : {
            action: editor,
            ...(own ? target(own) : {}),
            ...(editor === 'remove' ? {} : { text: input.get('text') }),
            ...(editor === 'edit' || editor === 'submit'
              ? {
                  score: Number(input.get('score')),
                  lang: input.get('lang'),
                  photo,
                }
              : {}),
          },
    );
    if (!body.success) {
      fail(error('VALIDATION'));
      return;
    }
    void send(body.data);
  }
  const cancel = (
    <button
      type="button"
      className="rv-link"
      onClick={() => {
        reset();
        focus();
      }}
    >
      {w('Скасувати', 'Cancel')}
    </button>
  );
  const actions = {
    submit: w('Написати відгук', 'Write a review'),
    edit: w('Редагувати', 'Edit'),
    appeal: w('Оскаржити', 'Appeal'),
    remove: w('Видалити', 'Remove'),
  };
  const open = (action: Editor) => {
    reset();
    edit(action);
  };
  const max = editor === 'appeal' ? 400 : 1000;
  return (
    <section className="reviews" aria-labelledby={'reviews-' + place}>
      <div className="rv-line">
        <h3 tabIndex={-1} ref={heading} id={'reviews-' + place}>
          {title}
          {feed && feed.count > 0 && <small>{feed.count}</small>}
        </h3>
        {feed?.average != null && (
          <strong className="rv-average">
            {feed.average.toLocaleString(lang, { minimumFractionDigits: 1 })} /
            5
          </strong>
        )}
        <button
          className="rv-refresh"
          aria-label={refresh}
          title={refresh}
          disabled={saving}
          onClick={() => update(page)}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {!feed ? (
        unavailable ? (
          <p role="alert">
            {w('Відгуки недоступні.', 'Reviews unavailable.')}{' '}
            <button className="rv-link" onClick={() => update(page)}>
              {refresh}
            </button>
          </p>
        ) : (
          <p role="status">{t.loading}</p>
        )
      ) : !feed.count ? (
        <p>
          {w('Поки немає опублікованих відгуків.', 'No published reviews yet.')}
        </p>
      ) : feed.average === null ? (
        <p>
          {w(
            'Середня оцінка з’явиться після ' + reviewThreshold + ' відгуків.',
            'The average appears after ' + reviewThreshold + ' reviews.',
          )}
        </p>
      ) : null}
      {feed?.distribution && feed.average != null && (
        <div
          className="rv-bars"
          role="group"
          aria-label={w('Розподіл оцінок', 'Rating distribution')}
        >
          {[5, 4, 3, 2, 1].map((n) => {
            const votes = feed.distribution![n - 1];
            return (
              <div key={n}>
                <span>{n} ★</span>
                <meter
                  aria-label={n + ' / 5'}
                  min={0}
                  max={feed.count}
                  value={votes}
                />
                <b>{votes}</b>
              </div>
            );
          })}
        </div>
      )}
      {notice && (
        <p className="rv-ok" role="status">
          {notice}
        </p>
      )}
      {feed &&
        available &&
        (!member ? (
          <button className="rv-link" onClick={() => guestView('login')}>
            <MessageSquarePlus size={18} />
            {w('Увійти, щоб залишити відгук', 'Sign in to review')}
          </button>
        ) : (
          own !== undefined && (
            <fieldset disabled={saving} className="rv-own">
              {own && (
                <>
                  <div className="rv-line">
                    <b>{w('Ваш відгук', 'Your review')}</b>
                    <span className="rv-state">{labels[own.state]}</span>
                  </div>
                  {!editor && <ReviewText item={own} />}
                  {own.reason && (
                    <p>
                      {w('Причина рішення', 'Reason')} · {reasons[own.reason]}
                    </p>
                  )}
                </>
              )}
              {!editor ? (
                <div className="rv-line">
                  {own ? (
                    (
                      [
                        'edit',
                        ...(own.canAppeal ? ['appeal' as const] : []),
                        'remove',
                      ] as const
                    ).map((a) => (
                      <button
                        key={a}
                        className="rv-link"
                        onClick={() => open(a)}
                      >
                        {actions[a]}
                      </button>
                    ))
                  ) : (
                    <button className="rv-link" onClick={() => open('submit')}>
                      <MessageSquarePlus size={18} />
                      {actions.submit}
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={(e) => submit(e)} key={editor}>
                  {editor === 'remove' ? (
                    <b>
                      {w(
                        'Видалити відгук назавжди?',
                        'Remove this review permanently?',
                      )}
                    </b>
                  ) : (
                    <>
                      {editor !== 'appeal' && (
                        <>
                          <label>
                            {w('Фото страви', 'Dish photo')}
                            <input
                              type="file"
                              disabled={saving}
                              accept="image/jpeg,image/png,image/webp"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                e.target.value = '';
                                fail('');
                                save(true);
                                try {
                                  if (file.size > 5242880) throw Error();
                                  const img = await createImageBitmap(file);
                                  try {
                                    const scale = Math.min(
                                      1,
                                      640 / Math.max(img.width, img.height),
                                    );
                                    const canvas =
                                      document.createElement('canvas');
                                    canvas.width = Math.round(
                                      img.width * scale,
                                    );
                                    canvas.height = Math.round(
                                      img.height * scale,
                                    );
                                    canvas
                                      .getContext('2d')!
                                      .drawImage(
                                        img,
                                        0,
                                        0,
                                        canvas.width,
                                        canvas.height,
                                      );
                                    const data = canvas.toDataURL(
                                      'image/jpeg',
                                      0.76,
                                    );
                                    if (data.length > 440000) throw Error();
                                    setPhoto(data);
                                  } finally {
                                    img.close();
                                  }
                                } catch {
                                  fail(
                                    w(
                                      'Оберіть зображення до 5 МБ.',
                                      'Choose an image up to 5 MB.',
                                    ),
                                  );
                                } finally {
                                  save(false);
                                }
                              }}
                            />
                          </label>
                          {(photo === undefined ? own?.photo : photo) && (
                            <div className="rv-line">
                              <img
                                width="96"
                                src={photo ?? own?.photo ?? undefined}
                                alt={w('Ваше фото', 'Your photo')}
                              />
                              <button
                                type="button"
                                className="rv-link"
                                onClick={() => setPhoto(null)}
                              >
                                {w('Прибрати фото', 'Remove photo')}
                              </button>
                            </div>
                          )}
                          <fieldset className="rv-score">
                            <legend>{w('Ваша оцінка', 'Your rating')}</legend>
                            {[1, 2, 3, 4, 5].map((score) => (
                              <label key={score}>
                                <input
                                  type="radio"
                                  name="score"
                                  value={score}
                                  required
                                  defaultChecked={own?.score === score}
                                />
                                <span>{score}</span>
                              </label>
                            ))}
                          </fieldset>
                          <label>
                            {w('Мова відгуку', 'Review language')}
                            <select
                              name="lang"
                              defaultValue={own?.lang ?? lang}
                            >
                              <option value="uk">
                                {w('Українська', 'Ukrainian')}
                              </option>
                              <option value="en">
                                {w('Англійська', 'English')}
                              </option>
                            </select>
                          </label>
                        </>
                      )}
                      <label>
                        {editor === 'appeal'
                          ? w(
                              'Що варто переглянути?',
                              'What should we reconsider?',
                            )
                          : w('Як усе пройшло?', 'How was it?')}
                        <textarea
                          required
                          name="text"
                          rows={4}
                          minLength={5}
                          maxLength={max}
                          defaultValue={editor === 'edit' ? own?.text : ''}
                        />
                        <small>
                          {w(
                            '5–' +
                              max +
                              ' символів. Без посилань і особистих даних.',
                            '5–' +
                              max +
                              ' characters. No links or personal details.',
                          )}
                        </small>
                      </label>
                      <p>
                        {editor === 'appeal'
                          ? w(
                              'Рішення перегляне інший модератор. Оскаржити його можна один раз.',
                              'Another moderator will review your appeal. You can appeal once.',
                            )
                          : editor === 'edit'
                            ? w(
                                'Після змін відгук буде приховано до повторної перевірки.',
                                'Edits hide this review until it is approved again.',
                              )
                            : w(
                                'Після перевірки опублікуємо оцінку й текст без вашого логіна.',
                                'Once approved, your score and text appear without your login.',
                              )}
                      </p>
                    </>
                  )}
                  <div className="rv-line">
                    <button className="primary">
                      {saving
                        ? t.loading
                        : editor === 'remove'
                          ? actions.remove
                          : editor === 'appeal'
                            ? w('Надіслати апеляцію', 'Submit appeal')
                            : w('На перевірку', 'Submit for review')}
                    </button>
                    {cancel}
                  </div>
                </form>
              )}
            </fieldset>
          )
        ))}
      {failure && (
        <p className="rv-error" role="alert">
          {failure}
        </p>
      )}
      {feed?.items
        .filter((r) => r.id !== own?.id)
        .map((item) => (
          <div key={item.id} className="rv-public">
            <ReviewText item={item} />
            {member &&
              own !== undefined &&
              !editor &&
              (report === item.id ? (
                <form onSubmit={(e) => submit(e, item)}>
                  <fieldset disabled={saving}>
                    <ReasonSelect />
                    <div className="rv-line">
                      <button className="secondary">
                        {w('Надіслати скаргу', 'Send report')}
                      </button>
                      {cancel}
                    </div>
                  </fieldset>
                </form>
              ) : (
                <button
                  className="rv-link"
                  disabled={saving}
                  onClick={() => {
                    reset();
                    flag(item.id);
                  }}
                >
                  <Flag size={15} />
                  {w('Поскаржитися', 'Report')}
                </button>
              ))}
          </div>
        ))}
      {feed && feed.count > reviewPageSize && (
        <div className="rv-line">
          <button
            className="secondary"
            disabled={saving || page === 1}
            onClick={() => update(page - 1)}
          >
            {t.back}
          </button>
          <span>
            {page} / {Math.ceil(feed.count / reviewPageSize)}
          </span>
          <button
            className="secondary"
            disabled={saving || page * reviewPageSize >= feed.count}
            onClick={() => update(page + 1)}
          >
            {w('Далі', 'Next')}
          </button>
        </div>
      )}
    </section>
  );
}
