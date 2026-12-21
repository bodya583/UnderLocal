import { useCopy } from './prototype/locale';
import { reviewReason, type Review } from '@underlocal/contracts/reviews';
import './reviews.css';

export function useReviewWords() {
  const { lang } = useCopy();
  const w = (uk: string, en: string) => (lang === 'uk' ? uk : en);
  const reasons = {
    spam: w('Реклама або спам', 'Advertising or spam'),
    privacy: w('Особисті дані', 'Personal information'),
    abuse: w('Образи чи погрози', 'Abuse or threats'),
    offTopic: w('Не про цей заклад', 'Unrelated to this place'),
  };
  const labels = {
    pending: w('На перевірці', 'Under review'),
    published: w('Опубліковано', 'Published'),
    rejected: w('Відхилено', 'Declined'),
    hidden: w('Приховано', 'Hidden'),
    appealed: w('На повторній перевірці', 'Under appeal'),
  };
  const errors: Record<string, string> = {
    VALIDATION: w(
      'Перевірте оцінку й текст. Приберіть посилання та спеціальні символи.',
      'Check your score and text. Remove links and special characters.',
    ),
    RATE_LIMITED: w(
      'Забагато дій. Спробуйте пізніше.',
      'Too many requests. Try again later.',
    ),
    ALREADY_REPORTED: w(
      'Ви вже повідомляли про цей відгук.',
      'You already reported this review.',
    ),
    CONFLICT: w(
      'Відгук змінився. Оновіть дані перед наступною дією.',
      'The review changed. Refresh before trying again.',
    ),
    FORBIDDEN: w(
      'Для цього рішення потрібен інший модератор.',
      'This requires another moderator.',
    ),
    NOT_FOUND: w(
      'Цей заклад або його відгуки вже недоступні.',
      'The place or its reviews are no longer available.',
    ),
  };
  const error = (code: string) =>
    errors[code] ??
    (['AUTH_REQUIRED', 'SESSION_EXPIRED', 'CSRF_REJECTED'].includes(code)
      ? w(
          'Сеанс завершився. Увійдіть знову.',
          'Your session expired. Sign in again.',
        )
      : w(
          'Не вдалося підтвердити дію. Оновіть відгуки.',
          'Could not confirm this action. Refresh reviews.',
        ));
  return {
    w,
    reasons,
    labels,
    error,
    refresh: w('Оновити відгуки', 'Refresh reviews'),
    title: w('Відгуки', 'Reviews'),
  };
}
export function ReasonSelect() {
  const { w, reasons } = useReviewWords();
  return (
    <label>
      {w('Причина', 'Reason')}
      <select name="reason" required defaultValue="">
        <option value="" disabled>
          {w('Оберіть причину', 'Select a reason')}
        </option>
        {reviewReason.options.map((reason) => (
          <option value={reason} key={reason}>
            {reasons[reason]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ReviewText({ item }: { item: Review }) {
  const { date } = useCopy();
  const { w } = useReviewWords();
  return (
    <div className="rv-entry">
      <div className="rv-line">
        <strong className="rv-mark">{item.score} / 5</strong>
        <small>
          {item.lang === 'uk'
            ? w('Українською', 'In Ukrainian')
            : w('Англійською', 'In English')}
        </small>
        <time dateTime={item.updated}>{date(item.updated)}</time>
      </div>
      <p lang={item.lang} dir="auto">
        {item.text}
      </p>
      {item.photo && (
        <img
          src={item.photo}
          width="160"
          loading="lazy"
          style={{ maxWidth: '100%', borderRadius: 14 }}
          alt={w('Фото до відгуку', 'Review photo')}
        />
      )}
      {item.reply && (
        <blockquote
          style={{
            borderInlineStart: '3px solid var(--action)',
            margin: '12px 0',
            paddingInlineStart: 12,
            overflowWrap: 'anywhere',
          }}
        >
          <strong>{w('Відповідь закладу', 'Venue response')}</strong>
          <p>{item.reply}</p>
        </blockquote>
      )}
    </div>
  );
}
