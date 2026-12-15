import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  CloudOff,
  Heart,
  MapPin,
  MapPinOff,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { placeResponse, type PlaceDetail } from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
import { Photo } from './art';
import { story } from './guide';
import { read } from './catalogue';
import {
  changeSaved,
  dismissNotice,
  favouritesEnabled,
  useFavourites,
} from './favourites';
import { GuestDialog, GuestBar } from './GuestProfile';
import { useGuest, discardRetry, writeGuest } from './guest';
import './saved.css';

export function HeartButton({ id, name }: { id: string; name: string }) {
  const { t } = useCopy();
  const { ids } = useFavourites();
  if (!favouritesEnabled) return null;
  const on = ids.includes(id);
  const label = on ? t.unbookmark : t.bookmark;
  return (
    <button
      className="heart"
      type="button"
      data-save={id}
      aria-pressed={on}
      aria-label={label + ' · ' + name}
      title={label}
      onClick={() => changeSaved({ id, kind: on ? 'remove' : 'add' })}
    >
      <Heart
        aria-hidden="true"
        key={String(on)}
        fill={on ? 'currentColor' : 'none'}
      />
    </button>
  );
}
export function SavedLink({ show }: { show: () => void }) {
  const { ids } = useFavourites();
  const { t, count } = useCopy();
  if (!favouritesEnabled) return null;
  return (
    <a
      className="saved-link"
      href="/saved"
      title={t.saved}
      aria-label={t.saved + ' · ' + count(ids.length)}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0)
          return;
        e.preventDefault();
        show();
      }}
    >
      <Heart aria-hidden="true" fill={ids.length ? 'currentColor' : 'none'} />
      <span>{t.saved}</span>
      {ids.length > 0 && <b>{ids.length}</b>}
    </a>
  );
}
export function SavedFeedback() {
  const { t } = useCopy();
  const { ids, previous, notice, memory } = useFavourites();
  const { pending } = useGuest();
  if (!favouritesEnabled) return null;
  const msg =
    notice === 'addedHere' && memory ? t.tempAdd : notice ? t[notice] : '';
  return (
    <>
      <GuestDialog />
      <div className="saved-feedback" data-active={!!notice}>
        <span role="status" aria-live="polite" aria-atomic="true">
          {msg && (
            <>
              {notice &&
                [
                  'addedHere',
                  'removedHere',
                  'cloudSaved',
                  'clearedHere',
                  'restoredHere',
                  'mergedSaved',
                ].includes(notice) && <Check aria-hidden="true" />}
              <span>
                {msg}
                {memory && <small>{t.tempSaved}</small>}
              </span>
            </>
          )}
        </span>
        {notice && previous && (
          <button onClick={() => changeSaved({ kind: 'undo', expected: ids })}>
            <Undo2 />
            {t.undoSaved}
          </button>
        )}
        {pending && (
          <button onClick={() => void writeGuest(pending)}>
            <RefreshCw />
            {t.retry}
          </button>
        )}
        {notice && (
          <button
            aria-label={t.close}
            onClick={pending ? discardRetry : dismissNotice}
          >
            <X />
          </button>
        )}
      </div>
    </>
  );
}

// Limit simultaneous public reads and drop queued work on unmount.
function reader() {
  let active = 0;
  const tasks: (() => void)[] = [];
  function start() {
    while (active < 4 && tasks.length) tasks.shift()!();
  }
  return (id: string, signal: AbortSignal, done: (result: Result) => void) => {
    tasks.push(() => {
      if (signal.aborted) return;
      active++;
      void read('places/' + id, placeResponse, signal)
        .then(({ data, meta }) => {
          if (!signal.aborted)
            done(
              data.id === id
                ? { place: data, demo: meta.mode === 'demo' }
                : 'error',
            );
        })
        .catch((e) => {
          if (!signal.aborted) done(e.message === '404' ? 'missing' : 'error');
        })
        .finally(() => {
          active--;
          start();
        });
    });
    start();
  };
}
type Result = { place: PlaceDetail; demo: boolean } | 'missing' | 'error';
type Open = (view: 'detail' | 'menu', id: string) => void;
function Entry({
  id,
  open,
  load,
}: {
  id: string;
  open: Open;
  load: ReturnType<typeof reader>;
}) {
  const { lang, t, price } = useCopy();
  const [result, set] = useState<Result>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    load(id, controller.signal, set);
    return () => controller.abort();
  }, [id, load, attempt]);
  if (!result)
    return (
      <div className="saved-loading" role="status" aria-label={t.loadingSaved}>
        <i />
        <span />
      </div>
    );
  if (typeof result === 'string') {
    const missing = result === 'missing';
    return (
      <div className="saved-problem">
        {missing ? <MapPinOff /> : <CloudOff />}
        <div>
          <strong>{missing ? t.noPlace : t.savedFailed}</strong>
          <p>{missing ? t.removedVenue : t.savedRetry}</p>
          <button onClick={() => retry((n) => n + 1)}>
            <RefreshCw />
            {t.retry}
          </button>
        </div>
        <HeartButton id={id} name={missing ? t.noPlace : t.savedFailed} />
      </div>
    );
  }
  const { place: p, demo } = result;
  const s = story(p, lang);
  return (
    <>
      <button
        className="saved-place"
        onClick={() => open('detail', id)}
        data-return={'saved-' + id}
      >
        <Photo tile={demo ? s.tile : null} />
        <span>
          <strong>{s.title}</strong>
          <span>
            <MapPin />
            {s.address}
          </span>
          <b>
            {p.averageBillMinor === null
              ? t.unknownBill
              : price(p.averageBillMinor)}
          </b>
          {p.temporaryClosed && <small>{t.temporary}</small>}
        </span>
      </button>
      <HeartButton id={id} name={s.title} />
      <button
        className="saved-menu"
        data-return={'saved-menu-' + id}
        onClick={() => open('menu', id)}
        aria-label={t.openMenu + ' · ' + s.title}
      >
        <BookOpen />
        {t.openMenu}
        <ChevronRight />
      </button>
    </>
  );
}
export function Saved({ open, browse }: { open: Open; browse: () => void }) {
  const { t, count } = useCopy();
  const { ids, memory, damaged } = useFavourites();
  const { account } = useGuest();
  const [load] = useState(reader);
  const modal = useRef<HTMLDialogElement>(null);
  const expected = useRef(ids);
  const [epoch, bump] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(ids);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) bump((n) => n + 1);
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  useEffect(() => {
    if (
      ids.length < previous.current.length &&
      document.activeElement === document.body
    )
      heading.current?.focus({ preventScroll: true });
    previous.current = ids;
  }, [ids]);
  return (
    <>
      <div className="saved-head">
        <h3 ref={heading} tabIndex={-1}>
          {count(ids.length)}
        </h3>
        {(!!ids.length || damaged) && (
          <button
            className="clear-saved"
            onClick={() => {
              expected.current = ids;
              modal.current?.showModal();
            }}
          >
            <Trash2 />
            {t.clearSaved}
          </button>
        )}
      </div>
      <GuestBar />
      {!account && (
        <div className="saved-scope" role="note">
          <Smartphone />
          <span>{memory ? t.tempSaved : t.onlyHere}</span>
        </div>
      )}
      {damaged && (
        <p className="saved-warning" role="alert">
          {t.brokenSaved}
        </p>
      )}
      {ids.length ? (
        <ol className="saved-list">
          {ids.map((id, i) => (
            <li key={id} style={{ animationDelay: Math.min(i, 5) * 36 + 'ms' }}>
              <Entry key={epoch} id={id} load={load} open={open} />
            </li>
          ))}
        </ol>
      ) : (
        <section className="saved-empty">
          <div className="saved-pile" aria-hidden="true">
            <Photo tile={0} />
            <Photo tile={2} />
            <Photo tile={1} />
            <Heart fill="currentColor" />
          </div>
          <h3>{t.savedEmpty}</h3>
          <p>{t.saveHint}</p>
          <button className="primary" onClick={browse}>
            <Search />
            {t.browseSaved}
          </button>
        </section>
      )}
      <dialog
        key={account?.member}
        className="saved-confirm"
        ref={modal}
        aria-labelledby="confirm-saved"
        aria-describedby="confirm-info"
        onClick={(e) => e.stopPropagation()}
        onCancel={(e) => e.stopPropagation()}
      >
        <Trash2 />
        <h3 id="confirm-saved">{t.confirmSaved}</h3>
        <p id="confirm-info">
          {account ? t.confirmCloud : memory ? t.tempSaved : t.confirmInfo}
        </p>
        <div>
          <button className="secondary" onClick={() => modal.current?.close()}>
            {t.keepSaved}
          </button>
          <button
            className="danger"
            onClick={() => {
              modal.current?.close();
              changeSaved({ kind: 'clear', expected: expected.current });
            }}
          >
            {t.clearNow}
          </button>
        </div>
      </dialog>
    </>
  );
}
