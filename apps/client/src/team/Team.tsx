import { samplePlace, sampleRevision } from '@underlocal/contracts/promotion';
import { promotionsEnabled } from '../promotion';
import { PromotionEditor } from './PromotionEditor';
import { reviewsEnabled } from '../reviewsEnabled';
import { waitEnabled } from '../wait';
import { WaitEditor } from './WaitEditor';
import {
  lazy,
  Suspense,
  useState,
  useRef,
  useEffect,
  type FormEvent,
} from 'react';
import {
  Footprints,
  FlaskConical,
  ArrowLeft,
  ArrowRight,
  Plus,
  LogOut,
  Check,
  ChevronRight,
  BookOpen,
  Clock3,
  Store,
  Eye,
  ShieldCheck,
} from 'lucide-react';
import { Brand, Loader } from '../Brand';
import { useTitle, editor as route } from '../Shell';
import { useCopy } from '../prototype/locale';
import { PreferencesButton } from '../PreferencesButton';
import { multiCity } from '../city';
import {
  cities,
  type CityId,
  withinCity,
  type OrderDestination,
} from '@underlocal/contracts/fynway';
import { Fields, useWords, blankDraft, type Form } from './fields';
import './team.css';
import { Inbox } from './Inbox';
import { useSuggestions } from '../Suggestions';
type Entry = {
  cityId?: CityId | null;
  stationFood?: true;
  id: string;
  visibility: 'draft' | 'published' | 'unpublished';
  version: number;
  working: Form;
  orderOptions?: OrderDestination[];
  name: Form['name'];
  hasPendingChanges: boolean;
  publishedRevisionId?: string | null;
};
import { Intake } from './Intake';
import { request, type Session, type Issue } from './request';
import { trailsEnabled, trailTitle } from '../trails';
const TrailEditor = lazy(() => import('./TrailEditor'));
const SubscriptionLab = lazy(() => import('./SubscriptionLab'));
const simulationEnabled = !!document.querySelector(
  'meta[name="fynway-subscription-simulator"][content="1"]',
);
const Queue = lazy(() => import('./ReviewQueue'));
const root = '/team/places';
const key = route?.[2];
export default function Team() {
  const { t, lang } = useCopy(),
    w = useWords();
  const suggestions = useSuggestions();
  const showTrails =
    trailsEnabled &&
    !key &&
    new URLSearchParams(location.search).get('trails') === '1';
  const showSimulation =
    simulationEnabled &&
    !key &&
    new URLSearchParams(location.search).get('subscription') === '1';
  const showReviews =
    reviewsEnabled &&
    !key &&
    new URLSearchParams(location.search).get('reviews') === '1';
  const showInbox =
    suggestions &&
    !key &&
    new URLSearchParams(location.search).get('inbox') === '1';
  const [session, setSession] = useState<Session>();
  const [rows, list] = useState<Entry[]>([]);
  const [page, go] = useState(1);
  const [total, count] = useState(0);
  const [record, setRecord] = useState<Entry>();
  const [value, change] = useState<Form>(blankDraft);
  const [area, chooseArea] = useState<CityId | ''>('');
  const outside = !!(
    multiCity &&
    area &&
    value.point &&
    !withinCity(area, value.point)
  );
  const needsCity = multiCity && (!area || outside);
  const cityHelp = w('Виберіть місто', 'Choose a city');
  const cityRange = w(
    'Точка за межами міста. Звірте координати й місто з джерелом.',
    'Point outside city limits. Check the city and coordinates against the source.',
  );
  const [dirty, mark] = useState(false);
  const [busy, wait] = useState(true);
  const [mode, setMode] = useState<'demo' | 'live'>();
  const demo = mode === 'demo';
  const [issue, error] = useState<Issue>();
  const [other, conflict] = useState<Entry>();
  const [status, notify] = useState('');
  const [tab, select] = useState(0);
  const actor = useRef('');
  const lock = useRef(false);
  const alert = useRef<HTMLDivElement>(null);
  const labels = {
    draft: w('Чернетка', 'Draft'),
    published: w('Опубліковано', 'Published'),
    unpublished: w('Знято з публікації', 'Unpublished'),
  };
  const add = w('Новий заклад', 'New place');
  const title = showTrails
    ? trailTitle[lang]
    : showSimulation
      ? w('Симулятор підписки', 'Subscription simulator')
      : showReviews
        ? w('Відгуки', 'Reviews')
        : showInbox
          ? w('Звернення гостей', 'Guest reports')
          : key
            ? (record?.working.name.original ?? add)
            : w('Заклади', 'Places');
  const save = w('Зберегти чернетку', 'Save draft');
  const publish = w('Опублікувати', 'Publish');
  const hide = w('Зняти з публікації', 'Unpublish');
  const pending = w(
    'Незбережені зміни буде втрачено. Продовжити?',
    'Unsaved changes will be lost. Continue?',
  );
  const login = w('Увійти', 'Sign in');
  const authed = !!session?.user;
  useTitle(authed ? title : t.team);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    if (issue) alert.current?.focus();
  }, [issue]);
  useEffect(() => {
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);
  function accept(entry: Entry) {
    setRecord(entry);
    chooseArea(entry.cityId ?? '');
    change(entry.working);
    mark(false);
    conflict(undefined);
    error(undefined);
  }
  async function boot() {
    const s = (await request<Session>('session')).data;
    setSession(s);
    if (!s.user) return;
    if (actor.current && actor.current !== s.user.id) {
      mark(false);
      change(blankDraft());
      setRecord(undefined);
      conflict(undefined);
      location.replace(root);
      return;
    }
    actor.current = s.user.id;
    if (route?.[1] === 'login') {
      location.replace(root);
      return;
    }
    if (showSimulation || showTrails) return;
    if (!key) {
      const response = await request<Entry[]>(
        'places?page=' + page + '&pageSize=25',
      );
      list(response.data);
      count(response.meta?.total ?? 0);
    } else if (key !== 'new' && !dirty)
      accept((await request<Entry>('places/' + key)).data);
  }
  async function execute(fn: () => Promise<void>, write = false) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    error(undefined);
    notify('');
    try {
      await fn();
    } catch (e) {
      const failure = e as Issue;
      if (
        ['AUTH_REQUIRED', 'SESSION_EXPIRED', 'CSRF_REJECTED'].includes(
          failure.code,
        )
      ) {
        setSession(undefined);
        try {
          const active = (await request<Session>('session')).data;
          if (
            active.user &&
            actor.current &&
            active.user.id !== actor.current
          ) {
            change(blankDraft());
            setRecord(undefined);
            list([]);
            mark(false);
            location.replace(root);
            return;
          }
          setSession(active);
        } catch {}
      }
      if (failure.code === 'FORBIDDEN') {
        change(blankDraft());
        setRecord(undefined);
        list([]);
        mark(false);
        conflict(undefined);
        setSession(undefined);
      }
      if (failure.code === 'VERSION_CONFLICT' && record)
        try {
          conflict((await request<Entry>('places/' + record.id)).data);
        } catch {}
      const path = failure.fields?.[0]?.path.replace(/^draft\./, '') ?? '';
      if (path)
        select(
          path.startsWith('sources')
            ? 3
            : path.startsWith('menu') || path.startsWith('orderLinks')
              ? 2
              : path.startsWith('hours') || path.startsWith('calendar')
                ? 1
                : 0,
        );
      error(
        write &&
          (!failure.code ||
            ['INTERNAL', 'UNAVAILABLE', 'NETWORK'].includes(failure.code))
          ? { code: 'UNCERTAIN' }
          : failure.code
            ? failure
            : { code: 'NETWORK' },
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void execute(boot);
    void fetch('/api/health')
      .then((r) => r.json())
      .then((r) => setMode(r.data.mode))
      .catch(() => {});
  }, [page]);
  function sign(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    void execute(async () => {
      const s = session ?? (await request<Session>('session')).data;
      await request('login', s, {
        login: data.get('login'),
        password: data.get('password'),
      });
      await boot();
    });
  }
  function persist(action: 'save' | 'publish' | 'unpublish') {
    if (
      action !== 'save' &&
      !confirm((action === 'publish' ? publish : hide) + '?')
    )
      return;
    void execute(async () => {
      const path = record ? 'places/' + record.id : 'places';
      const expectedVersion = record?.version;
      const response =
        action === 'save'
          ? await request<Entry>(
              path,
              session,
              {
                expectedVersion,
                draft: value,
                ...(multiCity ? { cityId: area } : {}),
              },
              record ? 'PUT' : 'POST',
            )
          : await request<Entry>(path + '/' + action, session, {
              expectedVersion,
            });
      accept(response.data);
      if (!record)
        history.replaceState(null, '', root + '/' + response.data.id);
      notify(
        action === 'save'
          ? w('Чернетку збережено', 'Draft saved')
          : labels[response.data.visibility],
      );
    }, true);
  }
  const errors: Record<string, string> = {
    AUTH_REQUIRED: w('Увійдіть повторно.', 'Sign in again.'),
    SESSION_EXPIRED: w(
      'Сесія завершилася. Увійдіть знову.',
      'Session expired. Sign in again.',
    ),
    INVALID_CREDENTIALS: w(
      'Перевірте логін і пароль.',
      'Check your login and password.',
    ),
    FORBIDDEN: w('Доступ закрито.', 'Access denied.'),
    CSRF_REJECTED: w(
      'Сесію оновлено. Перевірте дані.',
      'Session refreshed. Check your changes.',
    ),
    VERSION_CONFLICT: w(
      'Інший редактор зберіг нову версію. Ваші зміни залишилися у формі.',
      'Another editor saved a revision. Your edits remain in the form.',
    ),
    RATE_LIMITED: w(
      'Забагато спроб. Зачекайте перед повтором.',
      'Too many attempts. Wait before retrying.',
    ),
    NOT_FOUND: t.noPlace,
    INVALID_TRANSITION: w(
      'Стан закладу вже змінився.',
      'Place status has changed.',
    ),
    VALIDATION: w(
      'Перевірте заповнені поля та джерела.',
      'Check field values and evidence.',
    ),
    UNVERIFIED: w(
      'Потрібна повторна перевірка джерела.',
      'Review the source again.',
    ),
    TOO_LARGE: w('Зменште обсяг запису.', 'Reduce the record size.'),
    UNCERTAIN: w(
      'Підтвердження не надійшло. Звірте запис у списку перед повторенням.',
      'Confirmation missing. Check the list before retrying.',
    ),
  };
  const tabs = [
    w('Профіль', 'Profile'),
    t.schedule,
    t.menu,
    w('Джерела', 'Evidence'),
    w('Перегляд', 'Preview'),
  ];
  const icons = [Store, Clock3, BookOpen, ShieldCheck, Eye];
  const blocked =
    !!other ||
    issue?.code === 'UNCERTAIN' ||
    issue?.code === 'VERSION_CONFLICT';
  if (!session && busy) return <Loader />;
  return (
    <main className="team">
      <header>
        <a href="/">
          <Brand />
        </a>
        {demo && <span className="tag">{w('Зразок', 'Sample')}</span>}
        <PreferencesButton />
        {authed && (
          <button
            aria-label={w('Вийти', 'Sign out')}
            onClick={() => {
              if (!dirty || confirm(pending))
                void execute(async () => {
                  await request('logout', session, {});
                  change(blankDraft());
                  mark(false);
                  setRecord(undefined);
                  setSession(undefined);
                  list([]);
                  setTimeout(() => location.replace('/team/login'), 50);
                });
            }}
          >
            <LogOut />
          </button>
        )}
      </header>
      <div className="team-content" aria-busy={busy}>
        {issue && (
          <div className="problem" ref={alert} tabIndex={-1} role="alert">
            {issue.fields?.[0]?.path === 'stationFood'
              ? issue.fields[0].code === 'DUPLICATE'
                ? w(
                    'Цю точку на АЗС уже додано. Перевірте назву й адресу.',
                    'This counter is already listed. Check its name and address.',
                  )
                : issue.fields[0].code === 'RANGE'
                  ? w(
                      'Назва, адреса й координати мають збігатися з перевіреною точкою на АЗС.',
                      'The name, address and coordinates must match the approved counter.',
                    )
                  : w(
                      'Перевірте години кухні та підтвердьте в профілі, що тут готують їжу або каву.',
                      'Check the food service hours and confirm food or coffee availability in the profile evidence.',
                    )
              : issue.fields?.[0]?.path === 'cityId'
                ? issue.fields[0].code === 'RANGE'
                  ? cityRange
                  : issue.fields[0].code === 'DUPLICATE'
                    ? w(
                        'У цьому місті вже є заклад із такою назвою за цією адресою.',
                        'A place with this name and address already exists in this city.',
                      )
                    : w(
                        'Перевірте місто в профілі закладу.',
                        'Check the city in the place profile.',
                      )
                : (errors[issue.fields?.[0]?.code ?? ''] ??
                  errors[issue.code] ??
                  t.apiIssue)}
            {issue.fields && <span> · {tabs[tab]}</span>}
            {issue.code === 'UNCERTAIN' && (
              <a href={root} target="_blank" rel="noreferrer">
                {w('Звірити записи', 'Check records')}
              </a>
            )}
            {other && authed && (
              <>
                <p>
                  {w('Версія', 'Revision')} {other.version} ·{' '}
                  {other.working.name.original}
                </p>
                {Object.keys(other.working)
                  .filter(
                    (k) =>
                      JSON.stringify(other.working[k as keyof Form]) !==
                      JSON.stringify(value[k as keyof Form]),
                  )
                  .map((k) => (
                    <details key={k}>
                      <summary>
                        {
                          {
                            name: w('Назва', 'Name'),
                            address: w('Адреса', 'Address'),
                            kind: w('Тип', 'Type'),
                            description: w('Опис', 'Description'),
                            amenities: w(
                              'Зручності й оплата',
                              'Amenities & payment',
                            ),
                            features: w('Особливості', 'Features'),
                            categoryKeys: w('Категорії', 'Categories'),
                            point: t.location,
                            averageBillMinor: t.bill,
                            temporaryClosed: t.temporary,
                            photos: w('Зображення', 'Images'),
                            calendar: w('Графік та події', 'Hours and events'),
                            orderLinks: w('Замовлення', 'Ordering'),
                            photoIds: w('Схвалені фото', 'Approved photos'),
                            publicPhone: w('Телефон', 'Phone'),
                            website: t.siteLink,
                            hours: t.schedule,
                            menu: t.menu,
                            sources: tabs[3],
                          }[k as keyof Form]
                        }
                      </summary>
                      <pre>
                        {JSON.stringify(
                          other.working[k as keyof Form],
                          null,
                          2,
                        )}
                      </pre>
                    </details>
                  ))}
                <button
                  onClick={() => {
                    if (confirm(pending)) accept(other);
                  }}
                >
                  {w('Завантажити нову версію', 'Load newer revision')}
                </button>
              </>
            )}
            {['NETWORK', 'UNAVAILABLE', 'INTERNAL'].includes(issue.code) && (
              <button onClick={() => void execute(boot)}>{t.retry}</button>
            )}
          </div>
        )}
        {status && (
          <div className="success" role="status">
            <Check />
            {status}
          </div>
        )}
        {!authed ? (
          <form className="signin" onSubmit={sign}>
            <div className="signin-head">
              <ShieldCheck aria-hidden="true" />
              <h1>{t.team}</h1>
              <p>
                {w(
                  'Увійдіть, щоб редагувати заклади й меню.',
                  'Sign in to edit places and menus.',
                )}
              </p>
            </div>
            <label>
              {w('Логін', 'Login')}
              <input name="login" required autoComplete="username" />
            </label>
            <label>
              {w('Пароль', 'Password')}
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
              />
            </label>
            <button className="primary" disabled={busy}>
              {busy ? t.loading : login}
              <ArrowRight />
            </button>
          </form>
        ) : showTrails && session ? (
          <Suspense fallback={<Loader />}>
            <TrailEditor key={session.user?.id} session={session} mark={mark} />
          </Suspense>
        ) : showSimulation && session ? (
          <Suspense fallback={<Loader />}>
            <SubscriptionLab key={session.user?.id} session={session} />
          </Suspense>
        ) : showReviews && session ? (
          <Suspense fallback={<Loader />}>
            <Queue session={session} />
          </Suspense>
        ) : showInbox && session ? (
          <Inbox session={session} />
        ) : !key ? (
          <>
            <div className="team-title">
              <h1>
                {title} <small>{total}</small>
              </h1>
              <a className="primary" href={root + '/new'}>
                <Plus />
                {add}
              </a>
              {trailsEnabled && (
                <a className="secondary team-trails" href={root + '?trails=1'}>
                  <Footprints />
                  {trailTitle[lang]}
                </a>
              )}
              {reviewsEnabled && (
                <a className="secondary" href={root + '?reviews=1'}>
                  <ShieldCheck />
                  {w('Відгуки', 'Reviews')}
                </a>
              )}
              {suggestions && (
                <a className="secondary" href={root + '?inbox=1'}>
                  <Check />
                  {w('Звернення гостей', 'Guest reports')}
                </a>
              )}
              {demo && (
                <a className="secondary" href="/team/claims">
                  <ShieldCheck />
                  {w('Заявки й пропозиції', 'Claims and proposals')}
                </a>
              )}
            </div>
            {simulationEnabled && (
              <a
                className="secondary"
                style={{ marginBottom: 16 }}
                href={root + '?subscription=1'}
              >
                <FlaskConical aria-hidden="true" />
                {w('Симулятор підписки', 'Subscription simulator')}
              </a>
            )}
            {mode === 'live' && session && (
              <Intake
                key={session.user?.id}
                execute={execute}
                session={session}
                busy={busy}
              />
            )}
            <section className="directory">
              {rows.map((r) => (
                <a href={root + '/' + r.id} key={r.id}>
                  <strong>{r.name.original}</strong>
                  <span>
                    {multiCity &&
                      (r.cityId
                        ? cities[r.cityId].names[lang]
                        : w('Місто не підтверджено', 'City unconfirmed')) +
                        ' · '}
                    {r.stationFood &&
                      w('Їжа на АЗС · ', 'Petrol station food · ')}
                    {labels[r.visibility]}
                    {r.hasPendingChanges && r.visibility === 'published'
                      ? ' · ' + labels.draft
                      : ''}
                  </span>
                  <ChevronRight />
                </a>
              ))}
              {!rows.length && !busy && !issue && (
                <p>{w('Додайте перший заклад.', 'Add your first place.')}</p>
              )}
            </section>
            <div className="order">
              {page > 1 && (
                <button onClick={() => go(page - 1)}>{t.back}</button>
              )}
              {page * 25 < total && (
                <button onClick={() => go(page + 1)}>{t.loadMore}</button>
              )}
            </div>
          </>
        ) : (
          <>
            <a className="return" href={root}>
              <ArrowLeft />
              {w('Усі заклади', 'All places')}
            </a>
            {(record || key === 'new') && (
              <>
                <div className="team-title">
                  <h1>{title}</h1>
                  <span className="tag">
                    {record
                      ? labels[record.visibility] + ' · v' + record.version
                      : labels.draft}
                    {dirty
                      ? ' · ' + w('Є зміни', 'Edited')
                      : record?.visibility === 'published' &&
                          record.hasPendingChanges
                        ? ' · ' + labels.draft
                        : ''}
                  </span>
                </div>
                {record?.stationFood && (
                  <p className="team-counter" role="note">
                    <strong>{w('Їжа на АЗС', 'Petrol station food')}</strong>
                    {' · '}
                    {w(
                      'Вказуйте графік, чек і меню цієї точки. У джерелах профілю підтвердьте, що тут готують їжу або каву. Назва, адреса й координати закріплені за точкою.',
                      'Use this counter’s hours, bill and menu. Confirm food or coffee service in the profile evidence. The name, address and pin are fixed for this counter.',
                    )}
                  </p>
                )}
                {promotionsEnabled &&
                  record?.visibility === 'published' &&
                  session?.user &&
                  samplePlace.test(record.id) &&
                  sampleRevision.test(record.publishedRevisionId ?? '') && (
                    <PromotionEditor
                      key={record.id + '-' + record.version}
                      place={record.id}
                      session={session}
                    />
                  )}
                {waitEnabled &&
                  record?.visibility === 'published' &&
                  session?.user && (
                    <WaitEditor
                      key={record.id}
                      place={record.id}
                      session={session}
                      role="team"
                    />
                  )}
                <form
                  className="workspace"
                  onInvalidCapture={(e) => {
                    const section = (
                      e.target as HTMLElement
                    ).closest<HTMLElement>('[data-tab]');
                    if (section) select(Number(section.dataset.tab));
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (needsCity) {
                      select(0);
                      return;
                    }
                    if (!blocked) persist('save');
                  }}
                >
                  <nav>
                    {tabs.map((text, i) => {
                      const Icon = icons[i];
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => select(i)}
                          aria-pressed={i === tab}
                        >
                          <Icon />
                          {text}
                        </button>
                      );
                    })}
                  </nav>
                  <fieldset className="editing" disabled={busy}>
                    {multiCity && (
                      <div
                        className="team-city"
                        data-tab="0"
                        hidden={tab !== 0}
                      >
                        <label>
                          {w('Місто', 'City')}
                          <select
                            name="cityId"
                            required
                            value={area}
                            disabled={!!record?.cityId}
                            aria-describedby="city-rule"
                            onChange={(e) => {
                              chooseArea(e.target.value as CityId | '');
                              mark(true);
                              notify('');
                              if (issue?.fields?.[0]?.path === 'cityId')
                                error(undefined);
                            }}
                          >
                            <option value="">{cityHelp}</option>
                            {Object.values(cities).map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.names[lang]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <small id="city-rule" role="status">
                          {outside
                            ? cityRange
                            : record?.cityId
                              ? w(
                                  'Місто закріплено за закладом.',
                                  'The city is fixed for this place.',
                                )
                              : w(
                                  'Перевірте місто до збереження. Змінити його після цього не можна.',
                                  'Check the city before saving. It cannot be changed later.',
                                )}
                        </small>
                      </div>
                    )}
                    <Fields
                      key={record?.version ?? 0}
                      value={value}
                      demo={demo}
                      session={session}
                      placeId={record?.id}
                      orderOptions={record?.orderOptions}
                      onChange={(v) => {
                        mark(true);
                        change(v);
                        notify('');
                      }}
                      tab={tab}
                    />
                    <div className="commit">
                      {needsCity && tab !== 0 && (
                        <button type="button" onClick={() => select(0)}>
                          {outside
                            ? w('Звірте координати', 'Check coordinates')
                            : cityHelp}
                        </button>
                      )}
                      <button
                        className="primary"
                        disabled={blocked || !dirty || needsCity}
                      >
                        {busy ? t.loading : save}
                      </button>
                      {record && record.hasPendingChanges && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={
                            blocked ||
                            dirty ||
                            needsCity ||
                            (multiCity && !record.cityId)
                          }
                          onClick={() => persist('publish')}
                        >
                          {publish}
                        </button>
                      )}
                      {record?.visibility === 'published' && (
                        <button
                          type="button"
                          disabled={blocked || dirty}
                          onClick={() => persist('unpublish')}
                        >
                          {hide}
                        </button>
                      )}
                    </div>
                  </fieldset>
                </form>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
