import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudOff, MapPin, RefreshCw, Trash2 } from 'lucide-react';
import type { Text } from '@underlocal/contracts/fynway';
import { useCopy } from '../prototype/locale';
import { clearCopies, readCopies, watchCopies } from './storage';
import './cards.css';

export function useCopies() {
  const [cards, set] = useState(readCopies);
  useEffect(() => watchCopies(() => set(readCopies())), []);
  return cards;
}

export function Cards({ embedded = false }: { embedded?: boolean }) {
  const { lang, price, t, count } = useCopy();
  const uk = lang === 'uk';
  const cards = useCopies();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const local = (field: Text) =>
    field.lang === lang
      ? field.original
      : (field.translation ?? field.original);
  const request = useRef<AbortController | null>(null);
  const retry = useCallback(
    async (quiet = false) => {
      if (request.current) return;
      const controller = new AbortController();
      request.current = controller;
      if (!quiet) {
        setBusy(true);
        setError('');
      }
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const r = await fetch('/api/ready', {
          credentials: 'omit',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!r.ok || (await r.json()).data?.status !== 'ok') throw Error();
        window.clearTimeout(timeout);
        // The restored app revalidates saved copies once during startup.
        if (request.current === controller) {
          // Preserve the public search URL on reconnect without caching it.
          if (location.pathname === '/explore' && !embedded) location.reload();
          else location.replace('/saved');
        }
      } catch {
        if (request.current === controller && !quiet) {
          setError(
            uk
              ? 'З’єднання поки немає. Спробуйте пізніше.'
              : 'Still offline. Try again later.',
          );
          setBusy(false);
        }
      } finally {
        request.current = null;
        window.clearTimeout(timeout);
      }
    },
    [uk, embedded],
  );
  useEffect(() => {
    let timer: number | undefined;
    const online = () => {
      if (!document.hidden && navigator.onLine) void retry(true);
    };
    if (!embedded) {
      document.title = 'Fynway · ' + t.saved;
      window.addEventListener('online', online);
      document.addEventListener('visibilitychange', online);
      // A local server or Wi-Fi can return without an "online" event.
      let delay = 2000;
      const poll = () => {
        online();
        delay = Math.min(60000, delay * 2);
        timer = window.setTimeout(poll, delay);
      };
      timer = window.setTimeout(poll, delay);
    }
    return () => {
      request.current?.abort();
      request.current = null;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', online);
      window.removeEventListener('online', online);
    };
  }, [retry, t.saved, embedded]);
  return (
    <section className="pocket" aria-label={t.saved}>
      <div className="pocket-state">
        <CloudOff aria-hidden="true" />
        {uk ? 'Без зв’язку' : 'Offline'}
      </div>
      {!embedded && <h1>{t.saved}</h1>}
      <p>
        {cards.length
          ? uk
            ? 'Дані можуть бути застарілими. Карта й меню запрацюють, коли з’явиться інтернет.'
            : 'Details may be out of date. The map and menus need a connection.'
          : uk
            ? 'Офлайн-карток немає. Коли з’явиться інтернет, відкрийте «Обране» й натисніть «Зберегти офлайн».'
            : 'No offline copies. When you reconnect, open Saved and choose “Save offline”.'}
      </p>
      <button
        type="button"
        className="pocket-retry"
        disabled={busy}
        onClick={() => void retry()}
      >
        <RefreshCw aria-hidden="true" />
        {busy
          ? uk
            ? 'Перевіряємо зв’язок…'
            : 'Checking connection…'
          : t.retry}
      </button>
      <p role="status">{error}</p>
      {!!cards.length && (
        <>
          <div className="pocket-tools">
            <b>{count(cards.length)}</b>
            <button
              onClick={() => {
                if (!clearCopies())
                  setError(
                    uk ? 'Не вдалося стерти копії.' : 'Could not clear copies.',
                  );
              }}
            >
              <Trash2 />
              {uk ? 'Стерти копії' : 'Clear copies'}
            </button>
          </div>
          <ol>
            {cards.map((card) => {
              const minutes = Math.max(
                0,
                Math.floor((Date.now() - Date.parse(card.fetchedAt)) / 60000),
              );
              const ago =
                minutes < 1
                  ? uk
                    ? 'щойно'
                    : 'just now'
                  : new Intl.RelativeTimeFormat(uk ? 'uk' : 'en', {
                      style: 'short',
                    }).format(
                      -(minutes < 60 ? minutes : Math.floor(minutes / 60)),
                      minutes < 60 ? 'minute' : 'hour',
                    );
              return (
                <li key={card.id}>
                  <h2>{local(card.name)}</h2>
                  <p>
                    <MapPin aria-hidden="true" />
                    {local(card.address)}
                  </p>
                  {card.averageBillMinor !== null && (
                    <div>
                      <span>{t.bill}</span>
                      <b>{price(card.averageBillMinor)}</b>
                    </div>
                  )}
                  <time dateTime={card.fetchedAt}>
                    {uk ? 'Оновлено ' : 'Updated '}
                    {ago}
                  </time>
                </li>
              );
            })}
          </ol>
          <p>
            {uk
              ? 'Копії видаляються через 24 години після оновлення.'
              : 'Copies expire 24 hours after each update.'}
          </p>
        </>
      )}
    </section>
  );
}
