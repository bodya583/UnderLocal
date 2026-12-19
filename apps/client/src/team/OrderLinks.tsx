import type { OrderDestination } from '@underlocal/contracts/fynway';
import type { Draft } from '@underlocal/contracts/editor';
import { useCopy } from '../prototype/locale';
import { ArrowUpRight } from 'lucide-react';
import './orderLinks.css';

type Links = NonNullable<Draft['orderLinks']>;
export function OrderLinks({
  options,
  value,
  change,
}: {
  options: OrderDestination[];
  value: Links;
  change: (next: Links) => void;
}) {
  const { lang } = useCopy();
  const uk = lang === 'uk';
  return (
    <fieldset className="order-editor">
      <legend>
        {uk ? 'Замовлення на сайті сервісу' : 'Ordering on the provider’s site'}
      </legend>
      <small>
        {uk
          ? 'Виберіть адресу потрібної філії. Після публікації гості побачать лише підтверджені посилання.'
          : 'Select the correct branch. Guests see only verified links after publication.'}
      </small>
      {(['pickup', 'delivery'] as const).map((action) => {
        const title =
          action === 'pickup'
            ? uk
              ? 'Самовивіз'
              : 'Pickup'
            : uk
              ? 'Доставка'
              : 'Delivery';
        const allowed = options.filter((o) => o.action === action);
        const current = value.find((o) => o.action === action);
        const rest = value.filter((o) => o.action !== action);
        if (!allowed.length)
          return (
            <small key={action}>
              {title} ·{' '}
              {uk ? 'немає погоджених адрес' : 'no approved destinations'}
            </small>
          );
        return (
          <div key={action}>
            <label>
              {title}
              <select
                value={current?.url ?? ''}
                onChange={(e) => {
                  const link = allowed.find((o) => o.url === e.target.value);
                  change(
                    link ? [...rest, { ...link, reviewedUrl: null }] : rest,
                  );
                }}
              >
                <option value="">{uk ? 'Не показувати' : 'Hide link'}</option>
                {allowed.map((o) => (
                  <option key={o.url} value={o.url}>
                    {o.provider} · {new URL(o.url).pathname}
                  </option>
                ))}
              </select>
            </label>
            {current && (
              <>
                <a
                  dir="ltr"
                  href={current.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                >
                  <span>{current.url}</span>
                  <ArrowUpRight />
                </a>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={current.reviewedUrl === current.url}
                    onChange={(e) =>
                      change([
                        ...rest,
                        {
                          ...current,
                          reviewedUrl: e.target.checked ? current.url : null,
                        },
                      ])
                    }
                  />
                  {uk
                    ? 'Перевірено філію та спосіб отримання'
                    : 'Branch and fulfilment method verified'}
                </label>
              </>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
