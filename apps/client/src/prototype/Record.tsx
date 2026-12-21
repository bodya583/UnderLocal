import { localVenue } from '@underlocal/contracts/fynway';
import { SharePlace } from './SharePlace';
import { VisitActions } from './ProfileTools';
import { placeDirections } from '../trails';
import { counterLabels, countersEnabled } from './counterLabels';
import { CounterHours } from './CounterHours';
import { SpecialHours, Notices } from './Calendar';
import { calendarEnabled, calendarLabels } from '../calendarLabels';
import { AmenityDetails } from './Amenities';
import { showClassic } from '../amenityLabels';
import { dishesEnabled, dishLabels } from '../dishLabels';
import {
  currentDeclaration,
  substances,
  type DishMatch,
  type Declaration,
} from '@underlocal/contracts/fynway';
import type { Target } from './history';
import './dishes.css';
import { groups, options, ingredientKeys } from '@underlocal/contracts/fynway';
import { lazy, Suspense, useState, useEffect } from 'react';
import { GuestPass } from '../loyaltyGate';
import { reviewsEnabled } from '../reviewsEnabled';
import { RouteLink } from './RouteLink';
import { useProfileActivity } from '../activity';
import { waitEnabled, WaitIndicator } from '../wait';
import {
  MapPin,
  Navigation,
  Footprints,
  Clock3,
  ReceiptText,
  ChevronRight,
  CalendarCheck,
  Columns2,
  BookOpen,
  BookOpenText,
  TriangleAlert,
  Utensils,
  ArrowLeft,
  Phone,
  ArrowUpRight,
} from 'lucide-react';
import {
  kyivMinute,
  weekdayOf,
  opening,
  categories,
  placeResponse,
  menuResponse,
  freshness,
  cities,
  pilot,
  withinCity,
  type Point,
  type PlaceDetail,
  type Menu,
  type Text,
  type PlaceSummary,
} from '@underlocal/contracts/fynway';
import { multiCity, selectedCity, scopedUrl } from '../city';
import { Report } from './Report';
import { useSuggestions, staffPortals } from '../Suggestions';
import { blank } from './Controls';
import { useScreens } from './history';
import { Panel } from './Panels';
import { SavedLink, SavedFeedback, Saved, HeartButton } from './Saved';
import { favouritesEnabled } from './favourites';
import { Brand } from '../Brand';
import { direct, useTitle } from '../Shell';
import { useCopy } from './locale';
import { PreferencesButton } from '../PreferencesButton';
import { read } from './catalogue';
import { MenuTools } from './MenuTools';
import { Photo, CopyAddress } from './art';
import { Bill, Loading } from './Results';
import { story } from './guide';
import './style.css';
import './panels.css';
import './record.css';
const routingEnabled = !!document.querySelector(
  'meta[name="fynway-routing"][content="local-ors"]',
);
function RouteUnavailable({ close }: { close: () => void }) {
  const { t, lang } = useCopy();
  return (
    <div role="status">
      <p>
        {lang === 'uk'
          ? 'Піший маршрут недоступний. Відкрийте Google Maps.'
          : 'Walking routes are unavailable. Open Google Maps.'}
      </p>
      <button className="secondary" onClick={close}>
        {t.close}
      </button>
    </div>
  );
}
const Directions = lazy(() =>
  import('./Directions').catch(() => ({ default: RouteUnavailable })),
);
const Reviews = lazy(() => import('./Reviews'));
export const localText = (v: Text, lang: string) =>
  v.lang === lang ? v.original : (v.translation ?? v.original);
type Loaded = { p: PlaceDetail; m?: Menu; mode: 'demo' | 'live' };
type Props = {
  id: string;
  view: 'preview' | 'detail' | 'menu';
  searchOrigin?: Point | null;
  distance?: number | null;
  compare?: () => void;
  details: () => void;
  menu: (target?: Target) => void;
  matches?: DishMatch[];
  target?: Target;
  onMissing?: () => void;
  onPlace?: (place: PlaceDetail | undefined) => void;
};
export function RecordView(props: Props) {
  const { id, view } = props;
  const { t } = useCopy();
  const [attempt, retry] = useState(0);
  const [data, set] = useState<Loaded>();
  const [issue, fail] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function request() {
      const path = 'places/' + id;
      for (let i = 0; i < 2; i++) {
        const p = await read(path, placeResponse, signal);
        const m =
          view === 'menu'
            ? await read(path + '/menu', menuResponse, signal)
            : null;
        if (
          m &&
          (m.data.placeId !== p.data.id ||
            m.data.revisionId !== p.data.revisionId)
        )
          continue;
        if (!signal.aborted) {
          set({ p: p.data, m: m?.data, mode: p.meta.mode });
          props.onPlace?.(p.data);
        }
        return;
      }
      throw Error('retry');
    }
    set(undefined);
    fail('');
    const reload = () => {
      if (!document.hidden)
        void request().catch((e) => {
          if (!signal.aborted && e.message === '404') {
            props.onPlace?.(undefined);
            fail('404');
          }
        });
    };
    if (calendarEnabled || countersEnabled || routingEnabled)
      document.addEventListener('visibilitychange', reload);
    void request().catch((e) => {
      if (!signal.aborted) {
        props.onPlace?.(undefined);
        fail(e.message || 'error');
        if (e.message === '404') props.onMissing?.();
      }
    });
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', reload);
    };
  }, [id, view, attempt]);
  if (issue)
    return (
      <div className="message" role="alert">
        <h3>{issue === '404' ? t.noPlace : t.apiIssue}</h3>
        <button className="primary" onClick={() => retry((n) => n + 1)}>
          {t.retry}
        </button>
        <a href={scopedUrl('/explore')}>{t.backList}</a>
      </div>
    );
  if (!data || data.p.id !== id || (view === 'menu' && !data.m))
    return <Loading />;
  return <Facts {...props} {...data} />;
}
function DishInfo({ value, now }: { value?: Declaration; now: number }) {
  const { lang, date } = useCopy(),
    l = dishLabels[lang];
  const d = currentDeclaration(value, now);
  if (!d) return <small>{l.unknown}</small>;
  return (
    <span className="dish-info">
      <small>
        {l.checked} · {date(d.checkedAt)}
      </small>
      {substances.map((k) => (
        <small key={k}>
          {l.ingredients[k]} —{' '}
          {l.states[d.substances[k] ?? 'unknown'].toLocaleLowerCase(lang)}
        </small>
      ))}
      <small>
        {l.criteria.vegan} — {l.states[d.vegan].toLocaleLowerCase(lang)}
      </small>
      <small>
        {l.contact} — {l.states[d.crossContact].toLocaleLowerCase(lang)}
      </small>
      <small>{l.notice}</small>
    </span>
  );
}
function Facts({
  id,
  p,
  mode,
  m,
  view,
  details,
  compare,
  menu,
  target,
  matches,
  distance,
  searchOrigin,
}: Loaded & Props) {
  const { lang, t, price, date, length } = useCopy();
  const canReport = useSuggestions();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const sync = () => tick(Date.now());
    const expires = [
      ...(matches ?? []),
      ...(m?.sections.flatMap((s) => s.items) ?? []),
    ]
      .map((i) => Date.parse(i.declaration?.expiresAt ?? ''))
      .concat(
        Object.values(p.amenities ?? {}).map((f) =>
          Date.parse(f?.validUntil ?? ''),
        ),
      )
      .filter((t) => t > now);
    const timer = setTimeout(
      sync,
      Math.max(
        1,
        Math.min(
          60001 - (Date.now() % 60000),
          ...expires.map((t) => t - Date.now() + 1),
        ),
      ),
    );
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [now, m, matches, p.amenities]);
  const title = (v: Text) => localText(v, lang);
  const address = title(p.address);
  // Pass only the public pin. Google Maps determines the starting point.
  const url = placeDirections(p.point, mode);
  const status = opening(p, now);
  const l = dishLabels[lang];
  const hit =
    target &&
    m?.revisionId === target.revision &&
    m.sections.some((s) => s.items.some((i) => i.id === target.item))
      ? target.item
      : undefined;
  const [expanded, setExpanded] = useState<string>();
  useEffect(() => {
    if (!hit) return;
    const frame = requestAnimationFrame(() => {
      const el = document.getElementById('dish-' + hit);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hit]);
  const [plan, planning] = useState(false);
  const canPlan =
    routingEnabled &&
    mode === 'demo' &&
    (!multiCity || p.cityId === pilot) &&
    withinCity(pilot, p.point);
  const full = view === 'detail';
  const localDay = full && kyivMinute(now, p.zone)?.slice(0, 10);
  const weekday = localDay ? weekdayOf(localDay) : undefined;
  useProfileActivity(
    p.id,
    mode !== 'demo'
      ? null
      : full
        ? 'profile'
        : view === 'menu' && m && m.kind !== 'none'
          ? 'menu'
          : null,
  );
  const artwork = story(p);
  const art = mode === 'demo' ? artwork.tile : null;
  const image =
    p.counter && !p.cover ? null : (
      <Photo
        tile={art}
        fallback={artwork.fallback}
        media={p.cover}
        large={full}
      />
    );
  const counter = counterLabels[lang];
  const gallery = p.photos.filter(
    (m) => !('assetId' in m) || m.assetId !== p.cover?.assetId,
  );
  const tools = p.menuAccess && (
    <MenuTools
      key={p.revisionId}
      id={id}
      revision={p.revisionId}
      name={title(p.name)}
      access={p.menuAccess}
    />
  );
  if (m)
    return (
      <>
        <div className="menu-identity">
          {image}
          <div className="record-name">
            <div>
              {p.cityId && <small>{cities[p.cityId].names[lang]}</small>}
              <h3>{title(p.name)}</h3>
            </div>
            <HeartButton id={id} name={title(p.name)} />
          </div>
        </div>
        {p.counter && (
          <>
            <small>
              {counter.kind} · {counter.sample}
            </small>
            <CounterHours place={p} now={now} />
          </>
        )}
        {target && !hit && (
          <p role="status" className="dish-changed">
            {l.stale}
          </p>
        )}
        {m.kind === 'none' ? (
          <div className="message">
            <BookOpenText />
            <h3>{t.noMenu}</h3>
            <p>{t.noMenuHelp}</p>
          </div>
        ) : (
          <>
            <p className="checked">
              <CalendarCheck />
              {m.verifiedAt
                ? t.checked + ' ' + date(m.verifiedAt)
                : t.unverified}
            </p>
            {freshness(m.verifiedAt, now) === 'stale' && (
              <p className="warn" role="status">
                <TriangleAlert />
                {t.stale}
              </p>
            )}
            {tools}
            {p.calendar && <Notices items={p.calendar.notices} now={now} />}
            {m.photo && (
              <figure>
                <figcaption>{title(m.photo.alt)}</figcaption>
                <div
                  className="paper-menu"
                  role="img"
                  aria-label={title(m.photo.alt)}
                >
                  <BookOpen />
                  <b>{title(p.name)}</b>
                  <span>{title(m.photo.alt)}</span>
                  <small>{t.menuPhoto}</small>
                </div>
              </figure>
            )}
            {!dishesEnabled &&
              m.sections.some((s) =>
                s.items.some((i) =>
                  i.features?.some((k) => ingredientKeys.has(k)),
                ),
              ) && (
                <p className="ingredients-note">
                  {lang === 'uk'
                    ? 'За алергії уточніть у закладі склад страви й можливий контакт з алергенами.'
                    : 'For allergies, check ingredients and possible cross-contact with the venue.'}
                </p>
              )}
            {m.sections.length > 1 && (
              <nav className="jump" aria-label={t.sectionList}>
                {m.sections.map((s) => (
                  <a
                    key={s.id}
                    href={'#s' + s.id}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById('s' + s.id)?.focus();
                    }}
                  >
                    {title(s.title)}
                  </a>
                ))}
              </nav>
            )}
            {m.sections.map((s) => (
              <section key={s.id}>
                <h4 id={'s' + s.id} tabIndex={-1}>
                  {title(s.title)}
                </h4>
                {s.items.map((i) => (
                  <div
                    className="item"
                    key={i.id}
                    id={'dish-' + i.id}
                    tabIndex={hit === i.id ? -1 : undefined}
                    data-match={hit === i.id || undefined}
                  >
                    <span>
                      {title(i.name)}
                      {!dishesEnabled &&
                        i.features?.some((k) => ingredientKeys.has(k)) && (
                          <small className="menu-tags">
                            {options
                              .filter(
                                (o) =>
                                  i.features?.includes(o.key) &&
                                  ingredientKeys.has(o.key),
                              )
                              .map((o) => o[lang])
                              .join(' · ')}
                          </small>
                        )}
                      {i.portion && <small>{title(i.portion)}</small>}
                      {i.description && <small>{title(i.description)}</small>}
                      {dishesEnabled && (
                        <>
                          <button
                            type="button"
                            className="dish-details"
                            aria-expanded={(expanded ?? hit) === i.id}
                            onClick={() =>
                              setExpanded(
                                (expanded ?? hit) === i.id ? '' : i.id,
                              )
                            }
                          >
                            {lang === 'uk'
                              ? 'Склад і перевірка'
                              : 'Ingredient details'}
                            <ChevronRight />
                          </button>
                          {(expanded ?? hit) === i.id && (
                            <DishInfo value={i.declaration} now={now} />
                          )}
                        </>
                      )}
                      {i.photo && (
                        <small>
                          {'assetId' in i.photo ? (
                            <Photo tile={null} media={i.photo} />
                          ) : (
                            title(i.photo.alt)
                          )}
                        </small>
                      )}
                    </span>
                    {canReport ? (
                      <Report place={p} item={i} />
                    ) : (
                      <strong>
                        {i.priceMinor === null
                          ? t.noPrice
                          : price(i.priceMinor)}
                      </strong>
                    )}
                  </div>
                ))}
              </section>
            ))}
          </>
        )}
      </>
    );
  return (
    <>
      {image}
      <div
        className={
          p.counter && !p.cover
            ? 'place-heading counter-heading'
            : 'place-heading'
        }
      >
        <div>
          <span>
            {p.counter ? counter.kind : p.kind ? title(p.kind) : t.place}
            {p.cityId && ' · ' + cities[p.cityId].names[lang]}
          </span>
          <span
            className={
              'status ' +
              (status === 'opened'
                ? 'open'
                : status === 'hourShort'
                  ? ''
                  : 'closed')
            }
          >
            {p.counter ? counter[status] : t[status]}
          </span>
        </div>
        <div className="record-name">
          <h3>{title(p.name)}</h3>
          <HeartButton id={id} name={title(p.name)} />
        </div>
      </div>
      {localVenue(p.id) && (
        <a
          className="listing-source"
          href={localVenue(p.id)!.url}
          target="_blank"
          rel="noreferrer"
        >
          {lang === 'uk' ? 'Меню на сайті закладу' : 'View venue menu'}{' '}
          <ArrowUpRight size={15} />
        </a>
      )}
      {matches?.length ? (
        matches[0].revisionId !== p.revisionId ? (
          <p role="status" className="dish-changed">
            {l.stale}
          </p>
        ) : (
          <section className="dish-links">
            <h4>{l.matched}</h4>
            {matches.map((it) => (
              <button
                key={it.id}
                data-return={'dish-' + it.id}
                onClick={() => menu({ item: it.id, revision: it.revisionId })}
              >
                <span>
                  {title(it.name)}
                  <small>
                    {it.declaration && currentDeclaration(it.declaration, now)
                      ? l.checked + ' · ' + date(it.declaration.checkedAt)
                      : l.unknown}
                  </small>
                </span>
                <b>
                  {it.priceMinor == null ? t.noPrice : price(it.priceMinor)}
                </b>
                <ChevronRight />
              </button>
            ))}
          </section>
        )
      ) : null}
      {p.counter && <CounterHours place={p} now={now} />}
      {full && !!gallery.length && (
        <div className="gallery">
          {gallery.map((media, index) => (
            <figure key={index}>
              {'assetId' in media ? (
                <Photo tile={null} media={media} large />
              ) : (
                <Photo tile={5} />
              )}
              <figcaption>{title(media.alt)}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {full && p.description && (
        <p className="description">{title(p.description)}</p>
      )}
      <div className="venue-actions">
        {(direct || compare) &&
        (!multiCity ||
          (p.cityId && (direct || p.cityId === selectedCity.id))) ? (
          <button
            data-return="compare"
            className="compare-start"
            onClick={
              compare ??
              (() =>
                location.assign(
                  '/explore?view=map&selected=' +
                    id +
                    '&compare=1' +
                    (p.cityId ? '&city=' + p.cityId : ''),
                ))
            }
          >
            <Columns2 />
            {t.table}
          </button>
        ) : null}
        {url && (
          <div className="route-action">
            <RouteLink
              id={p.id}
              name={title(p.name)}
              url={url}
              mode={mode}
              showProvider={canPlan}
            />
          </div>
        )}
      </div>
      {url && mode === 'demo' && !localVenue(p.id) && (
        <small className="route-warning">
          {p.counter && counter.sample + ' · '}
          {t.pinNote}
        </small>
      )}
      {canPlan && (
        <div className="path-block" style={{ gridColumn: '1/-1' }}>
          {!plan ? (
            <button
              type="button"
              className="secondary show-path"
              style={{ width: '100%' }}
              onClick={() => planning(true)}
            >
              <Footprints />
              {lang === 'uk' ? 'Пішки у Fynway' : 'Walk with Fynway'}
            </button>
          ) : (
            <Suspense fallback={<p role="status">{t.loading}</p>}>
              <Directions
                key={p.id + p.revisionId}
                place={p}
                origin={searchOrigin ?? null}
                close={() => {
                  planning(false);
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLButtonElement>('.show-path')
                      ?.focus(),
                  );
                }}
              />
            </Suspense>
          )}
        </div>
      )}
      {waitEnabled && mode === 'demo' && (
        <WaitIndicator key={p.id} place={p.id} />
      )}
      {full && tools}
      {full && p.calendar && <Notices items={p.calendar.notices} now={now} />}
      <div className="facts">
        <div>
          <MapPin />
          <div>
            {address}
            {distance != null && (
              <small>
                <Navigation />
                {length(distance)} {t.away}
              </small>
            )}
          </div>
          <CopyAddress address={address} />
        </div>
        <div>
          <ReceiptText />
          <div>
            {t.bill}
            {full && p.checks.billAt && (
              <small>
                {t.checked} {date(p.checks.billAt)}
              </small>
            )}
          </div>
          <Bill p={p} />
        </div>
        {!full && p.menuKind !== 'structured' && (
          <div>
            <BookOpen />
            <div>
              {p.menuKind === 'none'
                ? t.noMenu
                : p.menuKind === 'photo'
                  ? t.image
                  : t.digitalMenu}
            </div>
          </div>
        )}
        {full && (
          <>
            <div>
              <Clock3 />
              <div className="weekly">
                {p.calendar && (
                  <SpecialHours days={p.calendar.overrides} now={now} />
                )}
                {p.counter
                  ? counter.weekly
                  : p.calendar?.overrides.length
                    ? calendarLabels[lang].weekly
                    : t.schedule}{' '}
                · {t.zone}
                {[...p.hours]
                  .sort((a, b) => a.weekday - b.weekday)
                  .map((day) => (
                    <div
                      key={day.weekday}
                      aria-current={
                        day.weekday === weekday ? 'date' : undefined
                      }
                    >
                      <span>
                        {new Date(
                          Date.UTC(2026, 0, 4 + day.weekday),
                        ).toLocaleDateString(
                          lang === 'uk' ? 'uk-UA' : 'en-GB',
                          { weekday: 'short', timeZone: 'UTC' },
                        )}
                      </span>
                      <span>
                        {day.state === 'unknown'
                          ? '—'
                          : day.state === 'closed'
                            ? t.closed
                            : day.intervals
                                .map(
                                  (i) =>
                                    i.start +
                                    '–' +
                                    i.end +
                                    (i.endDayOffset
                                      ? ' (' + t.nextDay + ')'
                                      : ''),
                                )
                                .join(', ')}
                      </span>
                    </div>
                  ))}
                <small>
                  {p.checks.hoursAt
                    ? t.checked + ' ' + date(p.checks.hoursAt)
                    : t.noHours}
                </small>
              </div>
            </div>
            <div>
              <Utensils />
              <div>
                {categories
                  .filter((c) => p.categoryKeys.includes(c.key))
                  .map((c) => c.label[lang])
                  .join(' · ')}
                {p.checks.profileAt && (
                  <small>
                    {t.profileCheck} {date(p.checks.profileAt)}
                  </small>
                )}
              </div>
            </div>
            {p.publicPhone && (
              <div>
                <Phone />
                <a href={'tel:' + p.publicPhone}>{p.publicPhone}</a>
              </div>
            )}
            {p.website && (
              <div>
                <ArrowUpRight />
                <a href={p.website} rel="noreferrer" target="_blank">
                  {t.siteLink}
                </a>
              </div>
            )}
          </>
        )}
      </div>
      {full && p.amenities && <AmenityDetails facts={p.amenities} now={now} />}
      {full && !!p.features?.length && (
        <dl className="venue-features">
          {groups
            .filter((g) => g.id !== 'ingredients')
            .map((g) => {
              const labels = g.options
                .filter(
                  (o) => showClassic(o.key) && p.features?.includes(o.key),
                )
                .map((o) => o[lang]);
              return labels.length ? (
                <div key={g.id}>
                  <dt>{g[lang]}</dt>
                  <dd>{labels.join(' · ')}</dd>
                </div>
              ) : null;
            })}
        </dl>
      )}
      {full && mode === 'demo' && (
        <GuestPass place={p.id} label={title(p.name) + ' · ' + address} />
      )}
      {full && (
        <SharePlace key={'share-' + p.id} id={p.id} name={title(p.name)} />
      )}
      {full && <VisitActions key={p.id} id={p.id} />}
      {full && reviewsEnabled && mode === 'demo' && (
        <Suspense fallback={<p role="status">{t.loading}</p>}>
          <Reviews key={p.id} place={p.id} />
        </Suspense>
      )}
      {full && <Report place={p} />}
      {full && staffPortals && mode === 'demo' && (
        <a className="secondary" href={'/claim/' + p.id}>
          {lang === 'uk'
            ? 'Це ваш заклад? Подати заявку'
            : 'Your venue? Request access'}
          <ChevronRight />
        </a>
      )}
      <div className="actions">
        {!full && (
          <button className="secondary" data-return="details" onClick={details}>
            {t.details}
            <ChevronRight />
          </button>
        )}
        <button
          className="primary"
          data-return="menu"
          onClick={() => {
            const first = matches?.[0];
            menu(
              first
                ? { item: first.id, revision: first.revisionId }
                : undefined,
            );
          }}
        >
          <BookOpen />
          {full ? t.openMenu : t.menu}
        </button>
      </div>
    </>
  );
}
export default function Direct() {
  const { t, lang } = useCopy();
  const [place, setPlace] = useState<PlaceDetail>();
  const name = place?.name;
  const { id, menu } = direct!;
  const [link] = useState(() => {
    const params = new URLSearchParams(location.search);
    if (
      !menu ||
      !dishesEnabled ||
      (!params.has('item') && !params.has('revision'))
    )
      return;
    const read = (key: string) =>
      params.getAll(key).length === 1 ? params.get(key)! : '';
    return { item: read('item'), revision: read('revision') };
  });
  const path = '/places/' + id;
  const title = name
    ? (menu ? t.menu + ' · ' : '') + localText(name, lang)
    : menu
      ? t.menu
      : t.place;
  useTitle(title);
  return (
    <main className="direct">
      <header>
        <a href="/">
          <Brand />
        </a>
        {favouritesEnabled && (
          <DirectSaved
            path={
              path +
              (menu
                ? '/menu' + (link ? '?' + new URLSearchParams(link) : '')
                : '')
            }
            title={title}
          />
        )}
        <PreferencesButton />
      </header>
      <article>
        <div className="direct-back">
          <a
            href={
              menu
                ? path
                : place?.cityId
                  ? '/explore?city=' + place.cityId
                  : '/explore'
            }
          >
            <ArrowLeft />
            {menu ? t.place : t.backList}
          </a>
        </div>
        <section className={'panel-body ' + (menu ? 'menu' : 'detail')}>
          <RecordView
            id={id}
            view={menu ? 'menu' : 'detail'}
            target={link}
            onPlace={setPlace}
            details={() => location.assign(path)}
            menu={() => location.assign(path + '/menu')}
          />
        </section>
      </article>
    </main>
  );
}

function DirectSaved({ path, title }: { path: string; title: string }) {
  const { t } = useCopy();
  const { current, open, back, close } = useScreens(blank, 'list', path);
  const { screen, id } = current;
  const label =
    screen === 'saved'
      ? t.saved
      : screen === 'detail'
        ? t.moreInfo
        : screen === 'menu'
          ? t.menu
          : title;
  useTitle(label);
  return (
    <>
      <SavedLink show={() => open('saved')} />
      {screen === 'home' && <SavedFeedback />}
      <Panel
        screen={screen}
        title={label}
        close={close}
        back={back}
        nested={screen !== 'saved'}
      >
        {screen === 'saved' && <Saved open={open} browse={back} />}
        {id && (screen === 'detail' || screen === 'menu') && (
          <RecordView
            key={screen + id}
            view={screen}
            id={id}
            details={() => open('detail', id)}
            menu={() => open('menu', id)}
          />
        )}
      </Panel>
    </>
  );
}
