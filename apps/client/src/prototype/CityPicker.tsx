import { useEffect, useState } from 'react';
import { cities, type CityId, cityId } from '@underlocal/contracts/fynway';
import { Check, ArrowRight, MapPin, Building2 } from 'lucide-react';
import { selectedCity, switchCity } from '../city';
import { useCopy } from './locale';
import './cityPicker.css';

export function CityPicker({
  results,
  review,
  cancel,
}: {
  results: boolean;
  review: boolean;
  cancel: () => void;
}) {
  const { lang, count, t } = useCopy();
  const uk = lang === 'uk';
  const [next, choose] = useState<CityId>(selectedCity.id);
  const [totals, update] = useState<Map<CityId, number> | null>();
  const [retry, again] = useState(0);
  useEffect(() => {
    const job = new AbortController();
    update(undefined);
    fetch('/api/cities', {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.any([job.signal, AbortSignal.timeout(9000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const { data } = await response.json();
        const values = new Map<CityId, number>();
        for (const row of data) {
          if (!Number.isSafeInteger(row.total) || row.total < 0) throw Error();
          values.set(cityId.parse(row.id), row.total);
        }
        if (values.size !== Object.keys(cities).length) throw Error();
        if (!job.signal.aborted) update(values);
      })
      .catch(() => {
        if (!job.signal.aborted) update(null);
      });
    return () => job.abort();
  }, [retry]);
  const changed = next !== selectedCity.id;
  return (
    <section className="city-panel">
      <p>
        {uk
          ? 'Карта й список показують заклади одного міста. Ви самі обираєте, від якого місця рахувати відстань.'
          : 'The map and list show one city at a time. You choose where to measure distances from.'}
      </p>
      <div
        className="city-choices"
        role="group"
        aria-label={uk ? 'Виберіть місто' : 'Choose a city'}
      >
        {Object.values(cities).map((city) => {
          const Icon = city.id === selectedCity.id ? MapPin : Building2;
          const n = totals?.get(city.id);
          return (
            <button
              key={city.id}
              className="city-option"
              data-city={city.id}
              aria-pressed={next === city.id}
              onClick={() => choose(city.id)}
            >
              <Icon aria-hidden="true" />
              <span>
                {city.names[lang]}
                <small>
                  {n === undefined
                    ? totals === null
                      ? ''
                      : t.loading
                    : n === 0
                      ? uk
                        ? 'Поки немає закладів'
                        : 'No places yet'
                      : count(n)}
                </small>
              </span>
              {next === city.id && <Check aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {totals === null && (
        <p role="alert">
          {t.dataFail}{' '}
          <button className="secondary" onClick={() => again((n) => n + 1)}>
            {t.retry}
          </button>
        </p>
      )}
      <p className="city-note" role="status">
        {changed
          ? review
            ? uk
              ? 'Після зміни міста скинемо місце пошуку, радіус і вибір закладу. Можна залишитися й переглянути їх.'
              : 'Changing cities clears the search point, radius and selected place. Stay here to review them first.'
            : uk
              ? 'У новому місті пошук почнеться з чистого поля. Обране збережеться.'
              : 'Your search field will be cleared. Saved places will stay in your favourites.'
          : uk
            ? 'Друге місто — умовна зона для перевірки каталогу.'
            : 'The second city is a simulated area for testing the catalogue.'}
      </p>
      <button
        className="primary city-apply"
        disabled={!changed || !totals}
        onClick={() => switchCity(next, results)}
      >
        {uk ? 'Змінити місто' : 'Change city'}
        <ArrowRight aria-hidden="true" />
      </button>
      <button className="secondary city-cancel" onClick={cancel}>
        {uk ? 'Залишитися' : 'Stay here'}
      </button>
    </section>
  );
}
