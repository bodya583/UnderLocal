import { ProfileTools } from './ProfileTools';
import { lazy, Suspense } from 'react';
const EmailForm = lazy(() =>
  import('../auth/EmailForm').then((m) => ({ default: m.EmailForm })),
);
const mailMode = document.querySelector<HTMLMetaElement>(
  'meta[name="fynway-email"]',
)?.content;
import { PilotWallet, hasLoyalty } from '../loyaltyGate';
import { reviewsEnabled } from '../reviewsEnabled';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Cloud,
  UserRound,
  LogOut,
  Trash2,
  X,
  Heart,
  LockKeyhole,
  RefreshCw,
} from 'lucide-react';
import { useCopy } from './locale';
import { useLocal } from './favourites';
import { authenticate, guestView, useGuest, writeGuest } from './guest';
import {
  placeResponse,
  type ReviewedPhoto,
} from '@underlocal/contracts/fynway';
import { read } from './catalogue';
import { Photo } from './art';
import { story } from './guide';
import './guest.css';

export function GuestBar() {
  const { t } = useCopy();
  const { available, account, offline } = useGuest();
  const local = useLocal();
  if (!available) return null;
  return (
    <div className="guest-bar">
      <button
        className="guest-open"
        onClick={() => guestView(account ? 'manage' : 'login')}
      >
        <span>{account ? <UserRound /> : <Cloud />}</span>
        <span>
          <strong>{account?.login ?? t.guestSync}</strong>
          <small role={offline ? 'status' : undefined}>
            {offline
              ? account
                ? t.guestOffline
                : t.guestUnavailable
              : account
                ? t.syncProfile
                : t.guestExtra}
          </small>
        </span>
        <ChevronRight />
      </button>
      {account && !!local.ids.length && (
        <button className="compare" onClick={() => guestView('merge')}>
          {t.guestReview}
          <ArrowRight />
        </button>
      )}
    </div>
  );
}

type PublicName = { title: string; tile: number | null; cover?: ReviewedPhoto };
function Compare() {
  const { t, lang, count } = useCopy();
  const { account, candidate } = useGuest();
  const { ids: local } = useLocal();
  const [known, set] = useState<
    Record<string, PublicName | 'missing' | 'failed'>
  >({});
  const [exclude, skip] = useState<string[]>([]);
  const [retry, reload] = useState(0);
  const ids = account?.ids ?? [];
  const added =
    candidate && !ids.includes(candidate) && !local.includes(candidate)
      ? [candidate]
      : [];
  const all = [...new Set([...added, ...local, ...ids])];
  const signature = all.join(',');
  useEffect(() => {
    const controller = new AbortController();
    let index = 0;
    async function load() {
      while (!controller.signal.aborted && index < all.length) {
        const id = all[index++];
        let entry: PublicName | 'missing' | 'failed';
        try {
          const r = await read(
            'places/' + id,
            placeResponse,
            controller.signal,
          );
          if (r.data.id !== id) throw Error();
          const info = story(r.data, lang);
          entry = {
            title: info.title,
            cover: r.data.cover,
            tile: r.meta.mode === 'demo' ? info.tile : null,
          };
        } catch (e) {
          entry = (e as Error).message === '404' ? 'missing' : 'failed';
        }
        if (!controller.signal.aborted)
          set((prev) => ({ ...prev, [id]: entry }));
      }
    }
    set({});
    for (let i = 0; i < 4; i++) void load();
    return () => controller.abort();
  }, [signature, lang, retry]);
  if (!account) return null;
  const candidates = [...local.filter((id) => !ids.includes(id)), ...added];
  const chosen = candidates.filter(
    (id) =>
      typeof known[id] === 'object' &&
      !exclude.includes(id) &&
      !account.removed.includes(id),
  );
  function group(title: string, list: readonly string[], canChoose = false) {
    if (!list.length) return null;
    return (
      <section className="compare-group">
        <strong>
          {title} · {count(list.length)}
        </strong>
        {list.map((id) => {
          const item = known[id],
            removed = account?.removed.includes(id);
          return (
            <label key={id}>
              {typeof item === 'object' ? (
                <>
                  <Photo tile={item.tile} media={item.cover} />
                  <span>
                    {item.title}
                    {removed && <small>{t.removedBefore}</small>}
                  </span>
                  {canChoose && !removed && (
                    <input
                      type="checkbox"
                      checked={!exclude.includes(id)}
                      onChange={(e) =>
                        skip(
                          e.target.checked
                            ? exclude.filter((v) => v !== id)
                            : [...exclude, id],
                        )
                      }
                    />
                  )}
                </>
              ) : item === 'missing' ? (
                t.noPlace
              ) : item === 'failed' ? (
                t.savedFailed
              ) : (
                t.loadingSaved
              )}
            </label>
          );
        })}
      </section>
    );
  }
  return (
    <>
      <p>{t.guestLeave}</p>
      {group(t.guestNew, added, true)}
      {group(
        t.onlyLocal,
        local.filter((id) => !ids.includes(id)),
        true,
      )}
      {group(
        t.bothSaved,
        local.filter((id) => ids.includes(id)),
      )}
      {group(
        t.onlyCloud,
        ids.filter((id) => !local.includes(id)),
      )}
      {Object.values(known).includes('failed') && (
        <button
          type="button"
          className="secondary"
          onClick={() => reload((n) => n + 1)}
        >
          <RefreshCw />
          {t.retry}
        </button>
      )}
      <button
        className="primary import-guest"
        disabled={!chosen.length}
        onClick={() =>
          void writeGuest({ kind: 'import', ids: chosen, consent: true })
        }
      >
        {t.guestImport} · {chosen.length}
      </button>
      <button className="guest-skip" onClick={() => guestView()}>
        {t.guestSkip}
      </button>
    </>
  );
}

const sprint =
  !mailMode && !!document.querySelector('meta[name="fynway-sprint"]');
export function GuestDialog() {
  const { t, lang } = useCopy();
  const { account, view, candidate, busy, error } = useGuest();
  const local = useLocal();
  const ref = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // Open after the parent panel has entered the modal stack on a direct sign-in link.
  useEffect(() => {
    const d = ref.current;
    if (!view || !d) return;
    d.showModal();
    title.current?.focus({ preventScroll: true });
    d.scrollTop = 0;
    return () => d.close();
  }, [view]);
  if (!view) return null;
  const signup = view === 'register';
  const auth = signup || view === 'login';
  const deleting = view === 'delete';
  const label = {
    login: t.logGuest,
    register: t.createGuest,
    recovery: t.guestForgot,
    manage: t.profileTitle,
    merge: t.guestMerge,
    delete: t.guestDelete,
  }[view];
  return (
    <dialog
      ref={ref}
      className="guest-dialog"
      aria-labelledby="guest-title"
      onCancel={(e) => {
        e.stopPropagation();
        e.preventDefault();
        guestView();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        className="guest-close"
        aria-label={t.close}
        disabled={busy}
        onClick={() => guestView()}
      >
        <X />
      </button>
      {view !== 'manage' && (
        <div className="guest-emblem">
          {auth ? (
            <Heart fill="currentColor" />
          ) : view === 'merge' ? (
            <Cloud />
          ) : deleting ? (
            <Trash2 />
          ) : (
            <UserRound />
          )}
        </div>
      )}
      <h2 id="guest-title" ref={title} tabIndex={-1}>
        {auth && candidate ? t.guestCap : label}
      </h2>
      {account && <strong className="guest-login">{account.login}</strong>}
      <fieldset disabled={busy} aria-busy={busy}>
        {error && (
          <p className="guest-error" role="alert">
            {t[error]}
          </p>
        )}
        {view === 'merge' ? (
          <Compare />
        ) : view === 'manage' ? (
          <>
            <ProfileTools />
            <p>{t.guestLeave}</p>
            {account && <PilotWallet />}
            {!!local.ids.length && (
              <button className="secondary" onClick={() => guestView('merge')}>
                {t.guestReview}
              </button>
            )}
            <button
              className="primary logout-guest"
              onClick={() => void authenticate('logout', {})}
            >
              <LogOut />
              {t.guestExit}
            </button>
            {!sprint && (
              <button
                className="delete-guest"
                onClick={() => guestView('delete')}
              >
                <Trash2 />
                {t.guestDelete}
              </button>
            )}
          </>
        ) : view === 'recovery' ? (
          <>
            <p>{t.recoverInfo}</p>
            <button className="secondary" onClick={() => guestView('login')}>
              <ArrowLeft />
              {t.logGuest}
            </button>
          </>
        ) : (
          <>
            <p>{deleting ? t.deleteInfo : t.guestBenefit}</p>
            {deleting && hasLoyalty && (
              <p>
                {lang === 'uk'
                  ? 'Картки візитів та їхню історію також буде видалено.'
                  : 'Your visit cards and their history will also be deleted.'}
              </p>
            )}
            {deleting && reviewsEnabled && (
              <p>
                {lang === 'uk'
                  ? 'Усі ваші відгуки та скарги також буде видалено.'
                  : 'Your reviews and reports will also be deleted.'}
              </p>
            )}
            {sprint && (
              <p>
                {lang === 'uk'
                  ? 'Для показу через Wi-Fi використовуйте лише тестовий профіль sprint1.'
                  : 'Use only the sprint1 test profile on this Wi-Fi preview.'}
              </p>
            )}
            {!deleting && !sprint && (
              <div className="guest-tabs">
                <button
                  aria-pressed={!signup}
                  onClick={() => guestView('login')}
                >
                  {t.logGuest}
                </button>
                <button
                  aria-pressed={signup}
                  onClick={() => guestView('register')}
                >
                  {t.createGuest}
                </button>
              </div>
            )}
            {auth && mailMode && !sprint ? (
              <Suspense fallback={<p>{t.loading}</p>}>
                <EmailForm
                  key={view}
                  signup={signup}
                  merge={!!(local.ids.length || candidate)}
                />
              </Suspense>
            ) : (
              <form
                key={view}
                onSubmit={(e) => {
                  e.preventDefault();
                  const body = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  void authenticate(
                    deleting ? 'delete' : signup ? 'register' : 'login',
                    deleting ? { ...body, confirm: true } : body,
                    !!(local.ids.length || candidate),
                  );
                }}
              >
                {!deleting && (
                  <label>
                    {t.guestLogin}
                    <input
                      name="login"
                      autoComplete={sprint ? 'off' : 'username'}
                      defaultValue={sprint ? 'sprint1' : ''}
                      required
                      minLength={signup ? 4 : 1}
                      maxLength={48}
                      pattern={signup ? '[a-zA-Z0-9_\\-]{4,48}' : undefined}
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                    {signup && <small>{t.guestRules}</small>}
                  </label>
                )}
                <label>
                  {t.guestPassword}
                  <input
                    name="password"
                    type="password"
                    autoComplete={
                      sprint
                        ? 'off'
                        : signup
                          ? 'new-password'
                          : 'current-password'
                    }
                    minLength={signup ? 15 : 1}
                    maxLength={signup ? 128 : 1024}
                    required
                  />
                  {signup && <small>{t.passRules}</small>}
                </label>
                <button className={deleting ? 'danger' : 'primary'}>
                  {label}
                  {!deleting && <ArrowRight />}
                </button>
              </form>
            )}
            {deleting ? (
              <button onClick={() => guestView('manage')}>
                {t.guestCancel}
              </button>
            ) : (
              <>
                {!signup && !sprint && (
                  <button
                    className="forgot"
                    onClick={() => guestView('recovery')}
                  >
                    {t.guestForgot}
                  </button>
                )}
                {!mailMode && (
                  <small className="demo-auth">
                    <LockKeyhole />
                    {t.guestDemo}
                  </small>
                )}
              </>
            )}
          </>
        )}
      </fieldset>
    </dialog>
  );
}
