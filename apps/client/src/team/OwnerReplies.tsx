import { useEffect, useState } from 'react';
import { publicReviews, reviewPageSize } from '@underlocal/contracts/reviews';
import { request, type Session } from './request';
import { ReviewText, useReviewWords } from '../reviewControls';
import { read } from '../prototype/catalogue';
import '../reviews.css';
export function OwnerReplies({
  place,
  session,
}: {
  place: string;
  session: Session;
}) {
  const { w } = useReviewWords();
  const [page, setPage] = useState(1),
    [busy, saving] = useState(false),
    [version, reload] = useState(0),
    [failed, fail] = useState(false);
  const [feed, setFeed] =
    useState<ReturnType<typeof publicReviews.parse>['data']>();
  useEffect(() => {
    const a = new AbortController();
    fail(false);
    setFeed(undefined);
    read('places/' + place + '/reviews?page=' + page, publicReviews, a.signal)
      .then(({ data }) => {
        if (!a.signal.aborted) setFeed(data);
      })
      .catch(() => {
        if (!a.signal.aborted) fail(true);
      });
    return () => a.abort();
  }, [place, page, version]);
  return (
    <details className="reviews">
      <summary>
        {w('Відгуки та відповіді', 'Reviews and replies')} {feed?.count}
      </summary>
      {failed && (
        <button type="button" onClick={() => reload((n) => n + 1)}>
          {w('Не вдалося оновити. Повторити', 'Update failed. Retry')}
        </button>
      )}
      {!feed && !failed && <p>{w('Завантаження…', 'Loading…')}</p>}
      {feed?.count === 0 && (
        <p>
          {w('Опублікованих відгуків ще немає.', 'No published reviews yet.')}
        </p>
      )}
      {feed?.items.map((item) => (
        <div key={item.id}>
          <ReviewText item={item} />
          <textarea
            aria-label={w('Ваша відповідь', 'Your reply')}
            id={'reply-' + item.id}
            defaultValue={item.reply ?? ''}
            maxLength={600}
            rows={3}
            placeholder={w(
              'Відповідь від імені закладу, 5–600 символів',
              'Reply as venue, 5–600 characters',
            )}
          />
          {[false, true].map((remove) =>
            remove && !item.reply ? null : (
              <button
                key={Number(remove)}
                type="button"
                disabled={busy}
                className="secondary"
                onClick={async () => {
                  const reply = remove
                    ? null
                    : (
                        document.getElementById(
                          'reply-' + item.id,
                        ) as HTMLTextAreaElement
                      ).value.trim();
                  saving(true);
                  try {
                    await request(
                      'reply',
                      session,
                      { id: item.id, revision: item.revision, reply },
                      'POST',
                      'owner',
                    );
                    reload((n) => n + 1);
                  } catch {
                    fail(true);
                  } finally {
                    saving(false);
                  }
                }}
              >
                {remove
                  ? w('Видалити відповідь', 'Remove reply')
                  : w('Зберегти відповідь', 'Save reply')}
              </button>
            ),
          )}
        </div>
      ))}
      {page > 1 && (
        <button type="button" onClick={() => setPage(page - 1)}>
          {w('Назад', 'Back')}
        </button>
      )}
      {feed && page * reviewPageSize < feed.count && (
        <button type="button" onClick={() => setPage(page + 1)}>
          {w('Далі', 'Next')}
        </button>
      )}
    </details>
  );
}
