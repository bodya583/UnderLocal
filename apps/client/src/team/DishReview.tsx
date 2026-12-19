import {
  substances,
  currentDeclaration,
  type Declaration,
} from '@underlocal/contracts/fynway';
import type { Verification } from '@underlocal/contracts/editor';
import { dishLabels } from '../dishLabels';
import { useCopy } from '../prototype/locale';

export function DishReview({
  value: v,
  change,
}: {
  value?: Verification;
  change: (v?: Verification) => void;
}) {
  const { lang, date } = useCopy(),
    l = dishLabels[lang];
  const w = (uk: string, en: string) => (lang === 'uk' ? uk : en);
  const d = v?.declaration;
  const patch = (keys: Partial<Declaration>) => {
    if (v) change({ ...v, declaration: { ...v.declaration, ...keys } });
  };
  const create = () => {
    const now = Date.now();
    change({
      reference: '',
      translationReviewed: false,
      declaration: {
        checkedAt: new Date(now).toISOString(),
        expiresAt:
          new Date(now + 30 * 86400000).toISOString().slice(0, 10) +
          'T23:59:59.999Z',
        substances: {},
        vegan: 'unknown',
        crossContact: 'unknown',
      },
    });
  };
  return (
    <details className="dish-review">
      <summary>
        {w(
          'Перевірка складу й перекладу',
          'Ingredients and translation review',
        )}
        {d
          ? ' · ' +
            (currentDeclaration(d)
              ? date(d.checkedAt)
              : w('Строк минув', 'Expired'))
          : ''}
      </summary>
      {!v || !d ? (
        <button type="button" className="secondary" onClick={create}>
          {w('Додати перевірку', 'Add a review')}
        </button>
      ) : (
        <>
          <p>
            {w(
              'Вказуйте лише підтверджені дані про цю позицію. Після зміни рецепта, назви, позначок чи джерела повторіть перевірку або вилучіть її.',
              'Enter only confirmed information for this item. Review again or remove this record if the recipe, name, tags or source change.',
            )}
          </p>
          <label>
            {w('Джерело для команди', 'Internal source')}
            <input
              maxLength={300}
              value={v.reference}
              required
              onChange={(e) => change({ ...v, reference: e.target.value })}
            />
          </label>
          <label>
            {l.checked} (UTC)
            <input
              type="date"
              value={d.checkedAt.slice(0, 10)}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => {
                if (e.target.value)
                  patch({ checkedAt: e.target.value + 'T00:00:00.000Z' });
              }}
            />
          </label>
          <label>
            {w('Діє до', 'Expires')} (UTC)
            <input
              type="date"
              min={d.checkedAt.slice(0, 10)}
              value={d.expiresAt.slice(0, 10)}
              onChange={(e) => {
                if (e.target.value)
                  patch({ expiresAt: e.target.value + 'T23:59:59.999Z' });
              }}
            />
          </label>
          {substances.map((k) => (
            <label key={k}>
              {l.ingredients[k]}
              <select
                value={d.substances[k] ?? 'unknown'}
                onChange={(e) =>
                  patch({
                    substances: { ...d.substances, [k]: e.target.value },
                  })
                }
              >
                {(['unknown', 'present', 'absent'] as const).map((key) => (
                  <option key={key} value={key}>
                    {l.states[key]}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            {l.criteria.vegan}
            <select
              value={d.vegan}
              onChange={(e) =>
                patch({ vegan: e.target.value as Declaration['vegan'] })
              }
            >
              {(['unknown', 'yes', 'no'] as const).map((key) => (
                <option key={key} value={key}>
                  {l.states[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l.contact}
            <select
              value={d.crossContact}
              onChange={(e) =>
                patch({
                  crossContact: e.target.value as Declaration['crossContact'],
                })
              }
            >
              {(['unknown', 'possible'] as const).map((key) => (
                <option key={key} value={key}>
                  {l.states[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={v.translationReviewed}
              onChange={(e) =>
                change({ ...v, translationReviewed: e.target.checked })
              }
            />
            {w('Переклад назви перевірено', 'Name translation reviewed')}
          </label>
          <button
            className="secondary"
            type="button"
            onClick={() => patch({ checkedAt: new Date().toISOString() })}
          >
            {w('Повторно перевірено зараз', 'Rechecked now')}
          </button>
          <button className="secondary" type="button" onClick={() => change()}>
            {w('Вилучити перевірку', 'Remove review')}
          </button>
        </>
      )}
    </details>
  );
}
