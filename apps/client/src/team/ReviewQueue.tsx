import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import {
  moderationAction,
  reviewQueue,
  type ReviewQueue,
} from '@underlocal/contracts/reviews';
import { useCopy } from '../prototype/locale';
import { ReasonSelect, ReviewText, useReviewWords } from '../reviewControls';
import { request, type Session, type Issue } from './request';

export default function Queue({ session }: { session: Session }) {
  const { w, title, labels, reasons, error, refresh } = useReviewWords();
  const { t } = useCopy();
  const [page, go] = useState(1);
  const [epoch, reload] = useState(0);
  const [queue, set] = useState<ReviewQueue>();
  const [failure, fail] = useState('');
  const [saving, save] = useState(false);
  const [status, notify] = useState('');
  useEffect(() => {
    let active = true;
    set(undefined);
    fail('');
    request('reviews?page=' + page)
      .then(({ data }) => {
        if (!active) return;
        const result = reviewQueue.parse(data);
        if (!result.items.length && page > 1) go(page - 1);
        else set(result);
      })
      .catch((e) => {
        if (active) fail(error(e.code));
      });
    return () => {
      active = false;
    };
  }, [page, epoch]);
  async function decide(
    e: FormEvent<HTMLFormElement>,
    item: ReviewQueue['items'][number],
  ) {
    e.preventDefault();
    if (saving) return;
    const action = (
      (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    )?.value;
    const reason = new FormData(e.currentTarget).get('reason');
    const parsed = moderationAction.safeParse({
      id: item.id,
      revision: item.revision,
      action,
      reports: item.reports.length,
      ...(action === 'reject' || action === 'hide' ? { reason } : {}),
    });
    fail('');
    notify('');
    if (!parsed.success) {
      fail(w('Оберіть причину рішення.', 'Choose a reason.'));
      return;
    }
    save(true);
    try {
      await request('reviews', session, parsed.data);
      notify(w('Рішення збережено.', 'Decision saved.'));
      reload((n) => n + 1);
    } catch (e) {
      fail(error((e as Issue).code));
    } finally {
      save(false);
    }
  }
  return (
    <section className="reviews rv-team">
      <a className="return rv-link" href="/team/places">
        <ArrowLeft size={18} />
        {w('Заклади', 'Places')}
      </a>
      <div className="rv-line">
        <h1>{title}</h1>
        <button
          className="rv-refresh"
          disabled={saving}
          aria-label={refresh}
          title={refresh}
          onClick={() => {
            notify('');
            reload((n) => n + 1);
          }}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      {failure && (
        <p role="alert" className="rv-error">
          {failure}
        </p>
      )}
      {status && (
        <p role="status" className="rv-ok">
          {status}
        </p>
      )}
      {!queue && !failure && <p role="status">{t.loading}</p>}
      {queue && !queue.items.length && (
        <p>
          {w(
            'Нових відгуків, скарг і апеляцій немає.',
            'No new reviews, reports or appeals.',
          )}
        </p>
      )}
      {queue?.items.map((item) => {
        const flagged = item.state === 'published';
        const reportReasons = [...new Set(item.reports)].map(
          (code) => reasons[code],
        );
        return (
          <div key={item.id} className="rv-case">
            <div className="rv-line">
              <h2>{item.name}</h2>
              <span className="rv-state">
                {flagged
                  ? w('Скарги', 'Reports') + ' · ' + item.reports.length
                  : labels[item.state]}
              </span>
            </div>
            <p>{item.address}</p>
            <ReviewText item={item} />
            {flagged && <b>{reportReasons.join(' · ')}</b>}
            {item.state === 'appealed' && item.reason && (
              <div className="rv-appeal">
                <b>
                  {w('Перше рішення', 'Previous decision')} ·{' '}
                  {reasons[item.reason]}
                </b>
                <p>{item.appeal}</p>
              </div>
            )}
            {item.blocked ? (
              <p>
                {w(
                  'Цей відгук має розглянути інший модератор.',
                  'Another moderator must handle this review.',
                )}
              </p>
            ) : (
              <form onSubmit={(e) => void decide(e, item)}>
                <fieldset disabled={saving}>
                  <ReasonSelect />
                  <small>
                    {w(
                      'Причина обов’язкова для відхилення або приховування. Низька оцінка не є порушенням.',
                      'Give a reason to decline or hide a review. A low score is allowed.',
                    )}
                  </small>
                  <div className="rv-line">
                    <button
                      className="primary"
                      formNoValidate
                      value={flagged ? 'dismiss' : 'approve'}
                    >
                      {flagged
                        ? w('Залишити відгук', 'Keep published')
                        : w('Опублікувати', 'Publish')}
                    </button>
                    <button
                      className="secondary"
                      value={flagged ? 'hide' : 'reject'}
                    >
                      {flagged
                        ? w('Приховати', 'Hide')
                        : w('Відхилити', 'Decline')}
                    </button>
                  </div>
                </fieldset>
              </form>
            )}
          </div>
        );
      })}
      {queue && (page > 1 || queue.more) && (
        <div className="rv-line">
          <button
            className="secondary"
            onClick={() => go(page - 1)}
            disabled={page === 1 || saving}
          >
            {t.back}
          </button>
          <span>{page}</span>
          <button
            className="secondary"
            onClick={() => go(page + 1)}
            disabled={!queue.more || saving}
          >
            {w('Далі', 'Next')}
          </button>
        </div>
      )}
    </section>
  );
}
