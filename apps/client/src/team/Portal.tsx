import { waitEnabled } from '../wait';
import { OperatorPass } from '../loyaltyGate';
import { ActivityPanel } from './ActivityPanel';
import { WaitEditor } from './WaitEditor';
import { options as featureOptions } from '@underlocal/contracts/fynway';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Store,
  LogOut,
  ChevronRight,
  Clock3,
  BookOpen,
  Eye,
  Search,
  Check,
  ShieldCheck,
  MapPin,
} from 'lucide-react';
import { Brand, Loader } from '../Brand';
import { useTitle } from '../Shell';
import { useCopy } from '../prototype/locale';
import { PreferencesButton } from '../PreferencesButton';
import { OwnerReplies } from './OwnerReplies';
import { reviewsEnabled } from '../reviewsEnabled';
import { Photo } from '../prototype/art';
import { Fields, type Form, useWords } from './fields';
import { request, type Session, type Issue } from './request';
import './team.css';
import './portal.css';

const path = location.pathname,
  staff = path === '/team/claims',
  claim = path.startsWith('/claim/'),
  editing = path.startsWith('/owner/places/');
const key = path.split('/').at(-1)!;
const root = '/owner/places';
const role = staff ? 'team' : 'owner';
const accessLost = new Set([
  'SESSION_EXPIRED',
  'AUTH_REQUIRED',
  'CSRF_REJECTED',
  'FORBIDDEN',
  'NOT_FOUND',
]);
type Place = { id: string; name: Form['name']; address: Form['address'] };
type EventRow = {
  id: string;
  state: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  reason?: string;
  created: string;
};
type Application = EventRow &
  Place & {
    placeId: string;
    revoked?: string;
    revocation?: string;
    channel: string;
  };
type Home = { places: (Place & Partial<EventRow>)[]; claims: Application[] };
type Revision = {
  version: number;
  draft: Form;
  latest?: EventRow & { version: number; draft: Form };
};
type Review = Application & {
  login: string;
  stale: boolean;
  draft?: Form;
  original?: Form;
};
type Queue = { claims: Review[]; proposals: Review[]; grants: Review[] };
type Send = (url: string, body: unknown, next?: string) => void;
function useText() {
  const { lang } = useCopy();
  return (v: Form['address']) =>
    v ? (v.lang === lang ? v.original : (v.translation ?? v.original)) : '';
}
function Venue({ place }: { place: Place }) {
  const text = useText();
  return (
    <span className="venue">
      <strong>{text(place.name)}</strong>
      <span>
        <MapPin />
        {text(place.address)}
      </span>
    </span>
  );
}

export default function Portal() {
  const w = useWords(),
    { t } = useCopy();
  const [session, auth] = useState<Session>(),
    [home, setHome] = useState<Home>(),
    [place, setPlace] = useState<Place>(),
    [revision, edit] = useState<Revision>(),
    [queue, review] = useState<Queue>();
  const [issue, error] = useState<Issue>(),
    [busy, wait] = useState(false),
    [saved, success] = useState(false);
  const [register, signUp] = useState(false);
  const blocked = useRef(false);
  const [interrupted, setInterrupted] = useState(false);
  const retryCheck = useRef<() => void>(() => {});
  const title = staff
    ? w('Перевірка заявок', 'Review requests')
    : claim
      ? w('Підтвердження закладу', 'Claim a venue')
      : editing
        ? w('Зміни закладу', 'Venue updates')
        : t.forPlace;
  useTitle(title);
  const back = staff ? '/team/places' : editing || claim ? root : '/';
  const fail = (e: Issue) => {
    if (accessLost.has(e.code)) {
      blocked.current = true;
      setInterrupted(false);
      edit(undefined);
      review(undefined);
      setHome(undefined);
      auth(undefined);
    }
    error(e);
    window.scrollTo(0, 0);
  };
  const read = async <T,>(url: string) =>
    (await request<T>(url, undefined, undefined, 'GET', role)).data;
  async function refresh() {
    if (staff) review(await read<Queue>('claims'));
    else if (editing) edit(await read<Revision>('places/' + key));
    else setHome(await read<Home>('claims'));
  }
  useEffect(() => {
    let stop = false;
    async function init() {
      const s = await read<Session>('session');
      if (claim) {
        const r = await fetch('/api/places/' + key);
        if (!r.ok) throw { code: 'NOT_FOUND' };
        setPlace((await r.json()).data);
      }
      if (stop) return;
      if (s.user) await refresh();
      if (!stop) auth(s);
    }
    init().catch((e) => {
      if (!stop) fail(e);
    });
    return () => {
      stop = true;
    };
  }, []);
  useEffect(() => {
    if (!session?.user) return;
    let active = true,
      checking = false;
    const verify = async () => {
      if (!active || checking || blocked.current || document.hidden) return;
      checking = true;
      try {
        const s = await read<Session>('session');
        if (
          s.user?.id !== session.user?.id ||
          s.csrfToken !== session.csrfToken
        )
          throw { code: 'SESSION_EXPIRED' };
        if (!staff) {
          const data = await read<Home>('claims?poll=1');
          if (editing && !data.places.some((p) => p.id === key))
            throw { code: 'FORBIDDEN' };
          if (active) setHome(data);
        }
        if (active) setInterrupted(false);
      } catch (e) {
        if (!active) return;
        const code = (e as Issue).code;
        if (accessLost.has(code)) {
          fail({
            code:
              code === 'FORBIDDEN' || code === 'NOT_FOUND'
                ? code
                : 'SESSION_EXPIRED',
          });
        } else {
          // Keep the mounted editor in memory until the same account and grant are verified.
          setInterrupted(true);
        }
      } finally {
        checking = false;
      }
    };
    retryCheck.current = verify;
    window.addEventListener('online', verify);
    const timer = setInterval(verify, 6000);
    window.addEventListener('pageshow', verify);
    document.addEventListener('visibilitychange', verify);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', verify);
      window.removeEventListener('pageshow', verify);
      document.removeEventListener('visibilitychange', verify);
    };
  }, [session]);
  async function send(url: string, body: unknown, next?: string) {
    if (busy || interrupted || blocked.current) return;
    wait(true);
    error(undefined);
    success(false);
    try {
      await request(url, session, body, 'POST', role);
      if (next) {
        location.assign(next);
        return;
      }
      await refresh();
      success(true);
      window.scrollTo(0, 0);
    } catch (e) {
      fail(e as Issue);
    } finally {
      wait(false);
    }
  }
  const messages: Record<string, string> = {
    INVALID_CREDENTIALS: w(
      'Перевірте логін і пароль.',
      'Check your login and password.',
    ),
    LOGIN_UNAVAILABLE: w(
      'Цей логін недоступний. Оберіть інший.',
      'That login is unavailable. Choose another.',
    ),
    FORBIDDEN: w(
      'Доступ до закладу закрито. Зміни не надіслано.',
      'Access ended. No changes sent.',
    ),
    SESSION_EXPIRED: w(
      'Сеанс завершено. Увійдіть знову.',
      'Session ended. Please sign in again.',
    ),
    VALIDATION: w(
      'Перевірте заповнені поля й час роботи.',
      'Check your entries and opening hours.',
    ),
    VERSION_CONFLICT: w(
      'Версія змінилася або команда вже редагує заклад. Оновіть дані перед повторною спробою.',
      'The version changed or a team draft is open. Refresh before retrying.',
    ),
    UNCHANGED: w(
      'Спочатку змініть дані закладу.',
      'Make a change before submitting.',
    ),
    PENDING: w('Заявка вже на розгляді.', 'A request is already pending.'),
    CLAIM_LIMIT: w(
      'До трьох заявок на заклад за 24 години. Спробуйте завтра.',
      'Three requests per venue in 24 hours. Try again tomorrow.',
    ),
    RATE_LIMITED: w(
      'Забагато спроб. Спробуйте пізніше.',
      'Too many attempts. Try later.',
    ),
    NOT_FOUND: w('Ця сторінка недоступна.', 'This page is unavailable.'),
  };
  if (!session && !issue) return <Loader />;
  return (
    <main className="team portal">
      <header>
        <a href="/">
          <Brand />
        </a>

        <PreferencesButton />
        {session?.user && (
          <button
            className="icon"
            aria-label={w('Вийти', 'Log out')}
            onClick={() => send('logout', {}, '/')}
          >
            <LogOut />
          </button>
        )}
      </header>
      <div className="portal-body">
        <a className="return" href={back}>
          <ArrowLeft />
          {staff
            ? w('Редактор', 'Editor')
            : back === root
              ? w('Мої заклади', 'My venues')
              : w('До пошуку', 'Back to search')}
        </a>
        {interrupted && (
          <div role="alert">
            {w(
              'Не вдалося перевірити доступ. Залиште вкладку відкритою, ми повторимо спробу.',
              'Could not verify access. Keep this tab open while we retry.',
            )}{' '}
            <button onClick={() => retryCheck.current()}>{t.retry}</button>
          </div>
        )}
        {issue && (
          <div role="alert">
            {messages[issue.code] ??
              w(
                'Не вдалося виконати дію. Перевірте з’єднання.',
                'Action failed. Check your connection.',
              )}{' '}
            {editing && revision && issue.code !== 'VERSION_CONFLICT' ? (
              <button onClick={() => error(undefined)}>
                {w('Закрити', 'Dismiss')}
              </button>
            ) : (
              <button onClick={() => location.reload()}>
                {w('Оновити', 'Reload')}
              </button>
            )}
          </div>
        )}
        {saved && (
          <p className="success" role="status">
            <Check />
            {w('Готово. Статус оновлено.', 'Done. Status updated.')}
          </p>
        )}
        <fieldset
          className="portal-screen"
          disabled={busy || interrupted}
          aria-busy={busy || interrupted}
        >
          {session &&
            !session.user &&
            (staff ? (
              <a href="/team/login" className="primary">
                {t.team}
                <ArrowRight />
              </a>
            ) : (
              <div className="gate">
                <div className="showcase">
                  <span>
                    <Store />
                    {t.forPlace}
                  </span>
                  <h1>{w('Ваш заклад у Fynway', 'Your venue on Fynway')}</h1>
                  <p>
                    {w(
                      'Пропонуйте зміни до меню, цін і графіка. Команда перевірить їх перед публікацією.',
                      'Suggest menu, price and opening hour updates. Our team reviews them before publication.',
                    )}
                  </p>
                  <div className="food-band">
                    <Photo tile={0} />
                    <Photo tile={1} />
                    <Photo tile={2} />
                  </div>
                </div>
                <form
                  className="gate-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send(
                      register ? 'register' : 'login',
                      Object.fromEntries(new FormData(e.currentTarget)),
                      claim ? path : root,
                    );
                  }}
                >
                  {place && <Venue place={place} />}
                  <h2>
                    {register
                      ? w('Створити профіль', 'Create a profile')
                      : w('Вхід для власників', 'Owner sign-in')}
                  </h2>
                  <p>
                    {w(
                      'Використовуйте вигадані дані й окремий пароль.',
                      'Use fictional details and a unique password.',
                    )}
                  </p>
                  <label>
                    {w('Логін', 'Login')}
                    <input
                      name="login"
                      autoComplete="username"
                      maxLength={register ? 48 : 140}
                      required
                      pattern={register ? '[a-zA-Z0-9_\\-]{4,48}' : undefined}
                    />
                    {register && (
                      <small>
                        {w(
                          '4–48 символів латиницею, цифри, дефіс або підкреслення.',
                          '4–48 Latin letters, numbers, hyphens or underscores.',
                        )}
                      </small>
                    )}
                  </label>
                  <label>
                    {w('Пароль', 'Password')}
                    <input
                      name="password"
                      type="password"
                      minLength={register ? 15 : 1}
                      maxLength={register ? 128 : 1024}
                      autoComplete={
                        register ? 'new-password' : 'current-password'
                      }
                      required
                    />
                    {register && (
                      <small>
                        {w(
                          'Щонайменше 15 символів.',
                          'At least 15 characters.',
                        )}
                      </small>
                    )}
                  </label>
                  <button className="primary">
                    {register
                      ? w('Створити профіль', 'Create profile')
                      : w('Увійти', 'Sign in')}
                    <ArrowRight />
                  </button>
                  <button
                    type="button"
                    className="alternate"
                    onClick={() => {
                      signUp(!register);
                      error(undefined);
                    }}
                  >
                    {register
                      ? w(
                          'Уже є профіль? Увійти',
                          'Already registered? Sign in',
                        )
                      : w('Створити профіль', 'Create profile')}
                  </button>
                  {!register && (
                    <small>
                      {w(
                        'Забули пароль? Для відновлення зверніться до адміністратора Fynway.',
                        'Contact the Fynway administrator to reset a forgotten password.',
                      )}
                    </small>
                  )}
                </form>
              </div>
            ))}
          {session?.user &&
            home &&
            !editing &&
            (claim && place ? (
              <Claim place={place} home={home} send={send} />
            ) : (
              <Dashboard home={home} send={send} />
            ))}
          {session?.user && revision && (
            <Edit
              session={session}
              revision={revision}
              send={send}
              key={revision.latest?.id + ':' + revision.latest?.state}
            />
          )}
          {session?.user && queue && <Moderation queue={queue} send={send} />}
        </fieldset>
      </div>
    </main>
  );
}

function Claim({
  home,
  place,
  send,
}: {
  place: Place;
  home: Home;
  send: Send;
}) {
  const w = useWords();
  if (home.places.some((p) => p.id === place.id))
    return (
      <a className="primary" href={root + '/' + place.id}>
        {w('Перейти до редагування', 'Edit venue')}
        <ArrowRight />
      </a>
    );
  if (home.claims.some((c) => c.placeId === place.id && c.state === 'pending'))
    return <Dashboard home={home} send={send} />;
  return (
    <form
      className="claim-sheet"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        send(
          'claims',
          {
            placeId: place.id,
            channel: data.get('channel'),
            consent: data.has('consent'),
          },
          root,
        );
      }}
    >
      <span className="kicker">
        <ShieldCheck />
        {w('Заявка на доступ', 'Request access')}
      </span>
      <Venue place={place} />
      <h2>
        {w('Як перевірити повноваження?', 'How can we verify your authority?')}
      </h2>
      <p>
        {w(
          'Команда окремо перевіряє адресу й ваше право представляти саме цей заклад. Дзвінки й документи не потрібні.',
          'We check the address and your authority at this location separately. No calls or documents needed.',
        )}
      </p>
      <label>
        {w('Спосіб перевірки', 'Verification method')}
        <select name="channel">
          <option value="onsite">
            {w('У закладі з керівником', 'On site with the manager')}
          </option>
          <option value="phone">
            {w(
              'За офіційним телефоном закладу',
              'Via the official venue phone',
            )}
          </option>
        </select>
      </label>
      <label className="agree">
        <input name="consent" type="checkbox" required />
        {w(
          'Маю повноваження представляти цей заклад і погоджуюся на перевірку.',
          'I represent this location and consent to verification.',
        )}
      </label>
      <button className="primary">
        {w('Подати заявку', 'Submit claim')}
        <ArrowRight />
      </button>
    </form>
  );
}
function Dashboard({ home, send }: { home: Home; send: Send }) {
  const w = useWords();
  const states = {
    pending: w('На розгляді', 'In review'),
    approved: w('Доступ надано', 'Access granted'),
    rejected: w('Відхилено', 'Declined'),
    withdrawn: w('Заявку відкликано', 'Withdrawn'),
  };
  return (
    <div className="dashboard">
      <div className="portal-title">
        <h1>{w('Мої заклади', 'My venues')}</h1>
        <a href="/explore?view=list" className="primary">
          <Search />
          {w('Знайти заклад', 'Find a venue')}
        </a>
      </div>
      {!home.places.length && (
        <div className="intro">
          <Photo tile={1} />
          <div>
            <h2>{w('Почніть із картки закладу', 'Start with a venue')}</h2>
            <p>
              {w(
                'Знайдіть заклад у каталозі, відкрийте деталі й натисніть «Це ваш заклад?». Після перевірки тут з’явиться доступ до редагування.',
                'Open a venue in the catalogue and select “Your venue?”. Editing becomes available after review.',
              )}
            </p>
          </div>
        </div>
      )}
      {home.places.map((p) => (
        <a className="business" href={root + '/' + p.id} key={p.id}>
          <Store />
          <Venue place={p} />
          {p.state === 'pending' && <small>{states.pending}</small>}
          <ChevronRight />
        </a>
      ))}
      <h2>{w('Заявки на доступ', 'Access requests')}</h2>
      {!home.claims.length && (
        <p>{w('Ви ще не подавали заявок.', 'No requests yet.')}</p>
      )}
      {home.claims.map((c) => (
        <section className="business" key={c.id}>
          <Venue place={c} />
          <div>
            <b>
              {c.revoked
                ? w('Доступ відкликано', 'Access revoked')
                : states[c.state]}
            </b>
            <p>
              {c.revocation === 'ACCOUNT_DISABLED'
                ? w('Профіль вимкнено', 'Account disabled')
                : (c.revocation ?? c.reason)}
            </p>
          </div>
          {c.state === 'pending' ? (
            <button
              className="secondary"
              onClick={() => send('claims/' + c.id + '/withdraw', {})}
            >
              {w('Відкликати', 'Withdraw')}
            </button>
          ) : home.claims.find((i) => i.placeId === c.placeId)?.id === c.id &&
            (c.revoked || c.state !== 'approved') ? (
            <a href={'/claim/' + c.placeId} className="secondary">
              {w('Подати повторно', 'Reapply')}
            </a>
          ) : null}
        </section>
      ))}
      <p>
        {w(
          'Не знайшли адресу? Нові заклади додає команда Fynway після окремої перевірки. Для перегляду відмови зверніться до адміністратора Fynway.',
          'Missing an address? The Fynway team checks and adds new venues separately. Contact the Fynway administrator to appeal.',
        )}
      </p>
    </div>
  );
}
function Edit({
  revision,
  send,
  session,
}: {
  revision: Revision;
  send: Send;
  session: Session;
}) {
  const w = useWords(),
    { t } = useCopy(),
    { latest, version, draft } = revision;
  const [tab, setTab] = useState(0);
  const resume =
    latest &&
    latest.version === version &&
    ['withdrawn', 'rejected'].includes(latest.state);
  const [value, change] = useState(resume ? latest.draft : draft);
  const names = [
    w('Заклад', 'Venue'),
    w('Графік', 'Hours'),
    t.menu,
    '',
    w('Перегляд', 'Preview'),
  ];
  return (
    <div className="dashboard">
      <h1>{draft.name.original}</h1>
      <OperatorPass
        place={key}
        label={[draft.name.original, draft.address?.original]
          .filter(Boolean)
          .join(' · ')}
        session={session}
      />
      <ActivityPanel place={key} />
      {reviewsEnabled && (
        <OwnerReplies key={key} place={key} session={session} />
      )}
      {waitEnabled && (
        <WaitEditor key={key} place={key} session={session} role="owner" />
      )}
      {latest?.state === 'rejected' && (
        <p role="status">
          {w(
            'Відхилено. Виправте й надішліть ще раз.',
            'Declined. Revise and resubmit.',
          )}{' '}
          {latest.reason}
        </p>
      )}
      {latest?.state === 'approved' && (
        <p>
          {latest.version + 1 === version
            ? w(
                'Прийнято до редакторської чернетки.',
                'Accepted into the team draft.',
              )
            : w(
                'Попередню пропозицію прийнято.',
                'Previous proposal accepted.',
              )}
        </p>
      )}
      {latest?.state === 'pending' ? (
        <div className="claim-sheet">
          <h2>{w('Зміни на перевірці', 'Changes in review')}</h2>
          <Fields tab={4} owner demo value={latest.draft} onChange={() => {}} />
          <button
            className="secondary"
            onClick={() => send('proposals/' + latest.id + '/withdraw', {})}
          >
            {w('Відкликати пропозицію', 'Withdraw proposal')}
          </button>
        </div>
      ) : (
        <div className="workspace">
          <nav>
            {[Store, Clock3, BookOpen, null, Eye].map(
              (Icon, i) =>
                Icon && (
                  <button
                    key={i}
                    aria-pressed={tab === i}
                    onClick={() => setTab(i)}
                  >
                    <Icon />
                    {names[i]}
                  </button>
                ),
            )}
          </nav>
          <div className="editing">
            <Fields tab={tab} demo owner value={value} onChange={change} />
            <div className="commit">
              <p>
                {waitEnabled
                  ? w(
                      'Зміни профілю, графіка й меню спочатку перевірить команда.',
                      'Our team reviews profile, hours and menu changes before publication.',
                    )
                  : w(
                      'Гості побачать зміни після перевірки й публікації.',
                      'Guests see changes only after review and publication.',
                    )}
              </p>
              <button
                className="primary"
                onClick={() =>
                  send('places/' + key + '/proposals', {
                    expectedVersion: version,
                    draft: value,
                  })
                }
              >
                {w('На перевірку', 'Submit for review')}
                <ArrowRight />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Moderation({ queue, send }: { queue: Queue; send: Send }) {
  const w = useWords(),
    { lang } = useCopy();
  const [tab, choose] = useState<'claims' | 'proposals' | 'grants'>('claims');
  const sections = {
    claims: w('Заявки', 'Claims'),
    proposals: w('Зміни', 'Changes'),
    grants: w('Доступ', 'Access'),
  };
  const grants = tab === 'grants';
  function decide(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const reason = form.get('reason'),
      note = form.get('note');
    const approve =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ===
      'approve';
    const needed = approve
      ? tab === 'claims'
        ? ['outlet', 'authority']
        : ['verified']
      : ['reason'];
    for (const name of needed) {
      const field = e.currentTarget.elements.namedItem(
        name,
      ) as HTMLInputElement;
      if (!form.has(name) || !String(form.get(name)).trim()) {
        field.setCustomValidity(
          approve
            ? w('Підтвердьте перевірку.', 'Confirm the check.')
            : w(
                'Вкажіть причину для заявника.',
                'Give a reason for the applicant.',
              ),
        );
        field.reportValidity();
        field.setCustomValidity('');
        return;
      }
    }
    const data = approve
      ? tab === 'claims'
        ? {
            approve,
            outlet: form.has('outlet'),
            authority: form.has('authority'),
            note: note || undefined,
          }
        : { approve, verified: form.has('verified') }
      : grants
        ? { reason }
        : { approve, reason };
    send(
      grants ? 'memberships/' + id + '/revoke' : tab + '/' + id + '/decision',
      data,
    );
  }
  return (
    <div className="dashboard">
      <h1>{w('Перевірка закладів', 'Venue review')}</h1>
      <nav className="review-nav">
        {(['claims', 'proposals', 'grants'] as const).map((k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => choose(k)}>
            {sections[k]} · {queue[k].length}
          </button>
        ))}
      </nav>
      {!queue[tab].length && (
        <p>{w('У цьому розділі поки порожньо.', 'Nothing here yet.')}</p>
      )}
      {queue[tab].map((row) => (
        <form
          className="review-item"
          key={row.id}
          onSubmit={(e) => decide(e, row.id)}
        >
          <a href={'/places/' + row.placeId}>
            <Venue place={row} />
            <ChevronRight />
          </a>
          <p>
            {row.login} · {new Date(row.created).toLocaleString(lang)}{' '}
            {row.channel &&
              ' · ' +
                (row.channel === 'onsite'
                  ? w('У закладі', 'On site')
                  : w('Телефоном', 'By phone'))}
          </p>
          {row.stale ? (
            <p>
              {w(
                'Версія змінилася. Відхиліть запит і поясніть, як подати його знову.',
                'Version changed. Decline and explain how to reapply.',
              )}
            </p>
          ) : tab === 'claims' ? (
            <>
              <label className="agree">
                <input name="outlet" type="checkbox" />
                {w(
                  'Перевірено заклад і адресу, дублікатів немає',
                  'Venue, address and duplicates checked',
                )}
              </label>
              <label className="agree">
                <input name="authority" type="checkbox" />
                {w(
                  'Підтверджено повноваження за вказаною адресою',
                  'Authority verified for this location',
                )}
              </label>
              <label>
                {w(
                  'Приватна нотатка без персональних даних',
                  'Private note without personal details',
                )}
                <input name="note" maxLength={280} />
              </label>
            </>
          ) : (
            row.original &&
            row.draft && (
              <>
                <Comparison before={row.original} after={row.draft} />
                <label className="agree">
                  <input name="verified" type="checkbox" />
                  {w(
                    'Перевірено зміни, адресу й права на зображення',
                    'Changes, address and image permissions reviewed',
                  )}
                </label>
              </>
            )
          )}
          <label>
            {w(
              'Причина відмови або відкликання для заявника',
              'Reason for rejection or revocation, shown to applicant',
            )}
            <input name="reason" maxLength={280} />
          </label>
          <div className="review-nav">
            <button className="secondary" value="decline">
              {grants
                ? w('Відкликати доступ', 'Revoke access')
                : w('Відхилити', 'Decline')}
            </button>
            {!grants && !row.stale && (
              <button className="primary" value="approve">
                {tab === 'claims'
                  ? w('Надати доступ', 'Grant access')
                  : w('У чернетку', 'Stage changes')}
              </button>
            )}
            {tab === 'proposals' && (
              <a href={'/team/places/' + row.placeId}>
                {w('До редактора', 'Open editor')}
                <ChevronRight />
              </a>
            )}
          </div>
        </form>
      ))}
    </div>
  );
}

function Comparison({ before, after }: { before: Form; after: Form }) {
  const { t, price, lang } = useCopy(),
    w = useWords();
  const text = (v: Form['address']) =>
    v ? [v.original, v.translation].filter(Boolean).join(' / ') : '';
  const media = (v: Form['photos'][number] | null) =>
    v
      ? [
          v.assetKey === 'fixture-food' ? w('Страва', 'Dish') : t.menu,
          text(v.alt),
        ].join(' · ')
      : '';
  function summary(d: Form) {
    const point = d.point ? [d.point.lat, d.point.lng].join(', ') : '';
    return {
      [w('Назва', 'Name')]: text(d.name),
      [t.address]: text(d.address),
      [w('Координати', 'Coordinates')]: point,
      [w('Опис', 'Description')]: text(d.description),
      [w('Тип', 'Type')]: text(d.kind),
      [w('Особливості', 'Features')]: featureOptions
        .filter((o) => d.features?.includes(o.key))
        .map((o) => o[lang])
        .join(', '),
      [w('Категорії', 'Categories')]: d.categoryKeys
        .map(
          (k) =>
            ({
              coffee: w('Кава', 'Coffee'),
              lunch: w('Обід', 'Lunch'),
              dessert: w('Десерти', 'Desserts'),
            })[k] ?? k,
        )
        .join(', '),
      [w('Фото', 'Photos')]: d.photos.map(media).join('\n'),
      [w('Телефон', 'Phone')]: d.publicPhone,
      [w('Сайт', 'Website')]: d.website,
      [t.bill]:
        d.averageBillMinor === null ? t.unknownBill : price(d.averageBillMinor),
      [t.temporary]: d.temporaryClosed ? w('Так', 'Yes') : w('Ні', 'No'),
      [w('Графік', 'Hours')]: d.hours
        .map(
          (day) =>
            new Date(2026, 0, 4 + day.weekday).toLocaleDateString(lang, {
              weekday: 'short',
            }) +
            ' ' +
            (day.state === 'unknown'
              ? '—'
              : day.state === 'closed'
                ? w('Вихідний', 'Closed')
                : day.intervals
                    .map(
                      (i) =>
                        i.start + '–' + i.end + (i.endDayOffset ? ' (+1)' : ''),
                    )
                    .join(', ')),
        )
        .join('\n'),
      [t.menu]:
        media(d.menu.photo) ||
        d.menu.sections
          .map((s) =>
            [
              text(s.title),
              ...s.items.map((i) =>
                [
                  text(i.name),
                  text(i.description),
                  featureOptions
                    .filter((o) => i.features?.includes(o.key))
                    .map((o) => o[lang])
                    .join(', '),
                  text(i.portion),
                  media(i.photo),
                  i.priceMinor === null ? t.noPrice : price(i.priceMinor),
                ]
                  .filter(Boolean)
                  .join(' · '),
              ),
            ].join('\n'),
          )
          .join('\n') ||
        t.noMenu,
    };
  }
  const a = summary(before),
    b = summary(after);
  return (
    <div className="comparison">
      <b>{w('Опубліковано', 'Published')}</b>
      <b>{w('Запропоновано', 'Proposed')}</b>
      {Object.keys(a)
        .filter((k) => a[k] !== b[k])
        .map((k) => (
          <div key={k}>
            <strong>{k}</strong>
            <span>{a[k] || '—'}</span>
            <span>{b[k] || '—'}</span>
          </div>
        ))}
    </div>
  );
}
