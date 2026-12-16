import { useState, useRef, useEffect, type FormEvent } from 'react';
import {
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
import { Fields, useWords, blankDraft, type Form } from './fields';
import './team.css';
import { Inbox } from './Inbox';
import { useSuggestions } from '../Suggestions';
type Entry = {
  id: string;
  visibility: 'draft' | 'published' | 'unpublished';
  version: number;
  working: Form;
  name: Form['name'];
  hasPendingChanges: boolean;
};
import { request, type Session, type Issue } from './request';
const root = '/team/places';
const key = route?.[2];
export default function Team() {
  const { t } = useCopy(),
    w = useWords();
  const suggestions = useSuggestions();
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
  const [dirty, mark] = useState(false);
  const [busy, wait] = useState(true);
  const [demo, setDemo] = useState(false);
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
  const title = showInbox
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
            : path.startsWith('menu')
              ? 2
              : path.startsWith('hours')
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
      .then((r) => setDemo(r.data.mode === 'demo'))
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
              { expectedVersion, draft: value },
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
            {errors[issue.fields?.[0]?.code ?? ''] ??
              errors[issue.code] ??
              t.apiIssue}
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
                            features: w('Особливості', 'Features'),
                            categoryKeys: w('Категорії', 'Categories'),
                            point: t.location,
                            averageBillMinor: t.bill,
                            temporaryClosed: t.temporary,
                            photos: w('Зображення', 'Images'),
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
            <ShieldCheck />
            <h1>{t.team}</h1>
            <p>
              {w(
                'Увійдіть, щоб редагувати заклади й меню.',
                'Sign in to edit places and menus.',
              )}
            </p>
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
            <section className="directory">
              {rows.map((r) => (
                <a href={root + '/' + r.id} key={r.id}>
                  <strong>{r.name.original}</strong>
                  <span>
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
                    <Fields
                      key={record?.version ?? 0}
                      value={value}
                      demo={demo}
                      onChange={(v) => {
                        mark(true);
                        change(v);
                        notify('');
                      }}
                      tab={tab}
                    />
                    <div className="commit">
                      <button className="primary" disabled={blocked || !dirty}>
                        {busy ? t.loading : save}
                      </button>
                      {record && record.hasPendingChanges && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={blocked || dirty}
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
