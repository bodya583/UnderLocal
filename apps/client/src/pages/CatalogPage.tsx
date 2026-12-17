import { venuePagePath, type Locale, type Venue } from '@underlocal/contracts';
import {
  ArrowUpRight,
  Coffee,
  Croissant,
  MapPin,
  SlidersHorizontal,
  Utensils,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { routes } from '@underlocal/contracts';
import { ApiError, getVenues } from '../api';
import { CheckRange } from '../components/CheckRange';
import { FilterSheet, Tags } from '../filters/FilterSheet';
import {
  categories,
  filterCount,
  matches,
  noFilters,
  type Filters,
} from '../filters/tagGroups';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; venues: Venue[] };

function venueIcon(tags: string[]): LucideIcon {
  const text = tags.join(' ').toLowerCase();
  if (/кав|coffee/.test(text)) return Coffee;
  if (/випіч|десерт|пекар|bakery|dessert/.test(text)) return Croissant;
  return Utensils;
}

export function CatalogPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getVenues()
      .then((venues) => {
        if (!cancelled) setState({ status: 'ready', venues });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Клієнт уже стер токен після 401, тож повертаємо на форму.
        if (err instanceof ApiError && err.status === 401)
          navigate(routes.login[locale], { replace: true });
        else setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [navigate, locale]);

  const venues = state.status === 'ready' ? state.venues : [];
  const visible = venues.filter((v) => matches(v, filters));
  const count = filterCount(filters);
  const category = categories.find((c) => c.key === filters.category);

  return (
    <section>
      <p className="district-name">
        <MapPin />
        Житомир
      </p>
      <h1>
        Каталог <em>закладів</em>
      </h1>

      {state.status === 'loading' && (
        <p className="catalog-state" role="status">
          Завантажуємо заклади…
        </p>
      )}
      {state.status === 'error' && (
        <p className="catalog-state form-error" role="alert">
          Не вдалося завантажити заклади
        </p>
      )}

      {state.status === 'ready' && (
        <>
          <div className="catalog-tools">
            <button
              type="button"
              className="secondary filters-open"
              onClick={() => setSheetOpen(true)}
            >
              <SlidersHorizontal />
              Фільтри
              {count > 0 && <b>{count}</b>}
            </button>
            {category && (
              <button
                type="button"
                className="active-tag"
                aria-label={'Прибрати · ' + category.label}
                onClick={() => setFilters((f) => ({ ...f, category: null }))}
              >
                {category.label}
                <X />
              </button>
            )}
            {filters.billMax && (
              <button
                type="button"
                className="active-tag"
                aria-label={'Прибрати · до ' + filters.billMax + ' грн'}
                onClick={() => setFilters((f) => ({ ...f, billMax: null }))}
              >
                до {filters.billMax} грн
                <X />
              </button>
            )}
            <Tags value={filters} update={setFilters} />
            {count > 0 && (
              <button
                type="button"
                className="reset-all"
                onClick={() => setFilters(noFilters)}
              >
                Скинути все
              </button>
            )}
          </div>

          {sheetOpen && (
            <FilterSheet
              venues={venues}
              value={filters}
              onApply={(f) => {
                setFilters(f);
                setSheetOpen(false);
              }}
              onReset={() => setFilters(noFilters)}
              onClose={() => setSheetOpen(false)}
            />
          )}

          {visible.length === 0 ? (
            <p className="catalog-state">Закладів не знайдено</p>
          ) : (
            <ul className="venues">
              {visible.map((venue, i) => {
                const Icon = venueIcon(venue.tags);
                return (
                  <li
                    key={venue.slug}
                    style={{ animationDelay: i * 40 + 'ms' }}
                  >
                    <Link to={venuePagePath(locale, venue.slug)}>
                      <Icon />
                      <span>
                        <strong>{venue.name}</strong>
                        <small>{venue.address}</small>
                      </span>
                      <span>{venue.tags.join(' · ')}</span>
                      <CheckRange venue={venue} />
                      <ArrowUpRight />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
