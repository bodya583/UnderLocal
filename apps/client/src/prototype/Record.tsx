import { groups, options, ingredientKeys } from '@underlocal/contracts/fynway';
import { useState, useEffect } from 'react';
import {
  MapPin,
  Navigation,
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
  opening,
  directions,
  categories,
  placeResponse,
  menuResponse,
  freshness,
  type PlaceDetail,
  type Menu,
  type Text,
  type PlaceSummary,
} from '@underlocal/contracts/fynway';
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
import { Photo, CopyAddress } from './art';
import { Bill, Loading } from './Results';
import { story } from './guide';
import './style.css';
import './panels.css';
import './record.css';
export const localText = (v: Text, lang: string) =>
  v.lang === lang ? v.original : (v.translation ?? v.original);
type Loaded = { p: PlaceDetail; m?: Menu; mode: 'demo' | 'live' };
type Props = {
  id: string;
  view: 'preview' | 'detail' | 'menu';
  distance?: number | null;
  compare?: () => void;
  details: () => void;
  menu: () => void;
  onMissing?: () => void;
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
        if (!signal.aborted) set({ p: p.data, m: m?.data, mode: p.meta.mode });
        return;
      }
      throw Error('retry');
    }
    set(undefined);
    fail('');
    void request().catch((e) => {
      if (!signal.aborted) {
        fail(e.message || 'error');
        if (e.message === '404') props.onMissing?.();
      }
    });
    return () => controller.abort();
  }, [id, view, attempt]);
  if (issue)
    return (
      <div className="message" role="alert">
        <h3>{issue === '404' ? t.noPlace : t.apiIssue}</h3>
        <button className="primary" onClick={() => retry((n) => n + 1)}>
          {t.retry}
        </button>
        <a href="/explore">{t.backList}</a>
      </div>
    );
  if (!data || data.p.id !== id || (view === 'menu' && !data.m))
    return <Loading />;
  return <Facts {...props} {...data} />;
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
  distance,
}: Loaded & Props) {
  const { lang, t, price, date, length } = useCopy();
  const canReport = useSuggestions();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const sync = () => tick(Date.now());
    const timer = setTimeout(sync, 60030 - (Date.now() % 60000));
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [now]);
  const title = (v: Text) => localText(v, lang);
  const address = title(p.address);
  // Pass only the public pin. Google Maps determines the starting point.
  const url =
    mode === 'live'
      ? directions(p.point, mode)
      : 'https://www.google.com/maps/dir/?' +
        new URLSearchParams({
          api: '1',
          destination: [p.point.lat, p.point.lng].join(','),
        });
  const status = opening(p, now);
  const full = view === 'detail';
  const art = mode === 'demo' ? story(p).tile : null;
  const image = <Photo tile={art} />;
  if (m)
    return (
      <>
        {image}
        <div className="record-name">
          <h3>{title(p.name)}</h3>
          <HeartButton id={id} name={title(p.name)} />
        </div>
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
            {m.sections.some((s) =>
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
                  <div className="item" key={i.id}>
                    <span>
                      {title(i.name)}
                      {i.features?.some((k) => ingredientKeys.has(k)) && (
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
                      {i.photo && (
                        <small>
                          <Photo tile={5} />
                          {title(i.photo.alt)}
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
      <div className="place-heading">
        <div>
          <span>{p.kind ? title(p.kind) : t.place}</span>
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
            {t[status]}
          </span>
        </div>
        <div className="record-name">
          <h3>{title(p.name)}</h3>
          <HeartButton id={id} name={title(p.name)} />
        </div>
      </div>
      {full && !!p.photos.length && (
        <div className="gallery">
          {p.photos.map((media, index) => (
            <figure key={index}>
              <Photo tile={5} />
              <figcaption>{title(media.alt)}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {full && p.description && (
        <p className="description">{title(p.description)}</p>
      )}
      <div className="venue-actions">
        {direct || compare ? (
          <button
            data-return="compare"
            className="compare-start"
            onClick={
              compare ??
              (() =>
                location.assign(
                  '/explore?view=map&selected=' + id + '&compare=1',
                ))
            }
          >
            <Columns2 />
            {t.table}
          </button>
        ) : null}
        {url && (
          <div className="route-action">
            <a
              className="secondary route-link"
              aria-label={t.routeLabel}
              title={t.routeLabel}
              href={url}
              rel="noopener noreferrer"
              target="_blank"
            >
              <Navigation />
              {lang === 'uk' ? 'Маршрут' : 'Directions'}
              <ArrowUpRight />
            </a>
          </div>
        )}
      </div>
      {url && mode === 'demo' && (
        <small className="route-warning">{t.pinNote}</small>
      )}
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
                {t.schedule} · {t.zone}
                {[...p.hours]
                  .sort((a, b) => a.weekday - b.weekday)
                  .map((day) => (
                    <div key={day.weekday}>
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
      {full && !!p.features?.length && (
        <dl className="venue-features">
          {groups
            .filter((g) => g.id !== 'ingredients')
            .map((g) => {
              const labels = g.options
                .filter((o) => p.features?.includes(o.key))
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
        <button className="primary" data-return="menu" onClick={menu}>
          <BookOpen />
          {full ? t.openMenu : t.menu}
        </button>
      </div>
    </>
  );
}
export default function Direct() {
  const { t } = useCopy();
  const { id, menu } = direct!;
  const path = '/places/' + id;
  const title = menu ? t.menu : t.place;
  useTitle(title);
  return (
    <main className="direct">
      <header>
        <a href="/">
          <Brand />
        </a>
        {favouritesEnabled && (
          <DirectSaved path={path + (menu ? '/menu' : '')} title={title} />
        )}
        <PreferencesButton />
      </header>
      <article>
        <div className="direct-back">
          <a href={menu ? path : '/explore'}>
            <ArrowLeft />
            {menu ? t.place : t.backList}
          </a>
        </div>
        <section className={'panel-body ' + (menu ? 'menu' : 'detail')}>
          <RecordView
            id={id}
            view={menu ? 'menu' : 'detail'}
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
