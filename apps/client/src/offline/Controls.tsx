import { useEffect, useState } from 'react';
import { Check, Download, RefreshCw, Share, Trash2 } from 'lucide-react';
import { useCopy } from '../prototype/locale';
import { install, register, useOffline } from './boot';
import { clearCopies, refreshCopies, type Result } from './storage';
import { useCopies } from './Cards';

export function Install() {
  const { status, prompt } = useOffline();
  const { lang, t } = useCopy();
  const [error, setError] = useState(false);
  const uk = lang === 'uk';
  if (status === 'failed')
    return (
      <div className="copy-tools">
        <p>
          {uk
            ? 'Офлайн-режим недоступний. Перевірте з’єднання й вільне місце.'
            : 'Offline mode is unavailable. Check your connection and free space.'}
        </p>
        <button onClick={() => void register()}>
          <RefreshCw />
          {t.retry}
        </button>
      </div>
    );
  if (
    status !== 'ready' ||
    window.matchMedia('(display-mode: standalone)').matches
  )
    return null;
  const safari =
    (navigator as Navigator & { standalone?: boolean }).standalone === false &&
    /Version\/.+Safari\//.test(navigator.userAgent);
  if (error)
    return (
      <p role="alert">
        {uk
          ? 'Оновіть сторінку, щоб спробувати ще раз.'
          : 'Reload to try installing again.'}
      </p>
    );
  if (prompt)
    return (
      <div className="preference-group">
        <button
          className="settings-row"
          onClick={() => void install().catch(() => setError(true))}
        >
          <Download />
          <span>{uk ? 'Встановити Fynway' : 'Install Fynway'}</span>
        </button>
      </div>
    );
  if (safari)
    return (
      <div className="copy-tools">
        <strong>
          <Share />
          {uk ? 'Fynway на початковому екрані' : 'Fynway on your Home Screen'}
        </strong>
        <p>
          {uk
            ? 'У Safari торкніться «Поділитися», потім «На початковий екран» і «Додати».'
            : 'In Safari, tap Share, Add to Home Screen, then Add.'}
        </p>
      </div>
    );
  return null;
}

export function useDisconnected() {
  const { status } = useOffline();
  const [offline, set] = useState(!navigator.onLine);
  useEffect(() => {
    const sync = () => set(!navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  return status === 'ready' && offline;
}

export function OfflineControls({ ids }: { ids: readonly string[] }) {
  const { status } = useOffline();
  if (status !== 'ready') return null;
  return <Controls ids={ids} />;
}
function Controls({ ids }: { ids: readonly string[] }) {
  const { lang, count, t } = useCopy();
  const cards = useCopies();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();
  useEffect(() => setResult(undefined), [ids]);
  const uk = lang === 'uk';
  if (!ids.length && !cards.length) return null;
  const complete =
    ids.length === cards.length && cards.every((c) => ids.includes(c.id));
  const save = async () => {
    setResult(undefined);
    setBusy(true);
    setResult(await refreshCopies(ids));
    setBusy(false);
  };
  const message = {
    partial: uk
      ? 'Деякі картки не вдалося оновити. Спробуйте ще раз.'
      : 'Some cards could not be updated. Try again.',
    quota: uk
      ? 'Не вдалося зберегти. Звільніть місце або дозвольте браузеру зберігати дані.'
      : 'Free some space or allow site storage to save copies.',
    unavailable: uk
      ? 'Для деяких закладів офлайн-копії недоступні.'
      : 'Some places are unavailable offline.',
    cancelled: uk
      ? 'Список змінився. Спробуйте ще раз.'
      : 'Your list changed. Try again.',
  };
  return (
    <section className="copy-tools">
      <strong>
        {cards.length ? (
          <>
            <Check />
            {uk ? 'Офлайн' : 'Offline'} · {count(cards.length)}
          </>
        ) : uk ? (
          'Доступ без інтернету'
        ) : (
          'Offline access'
        )}
      </strong>
      <p>
        {uk
          ? 'Назви, адреси й середні чеки будуть доступні всім у цьому браузері протягом 24 годин після оновлення.'
          : 'Anyone using this browser can see names, addresses and average bills for 24 hours after each update.'}
      </p>
      <div>
        {!!ids.length && (
          <button disabled={busy} onClick={() => void save()}>
            {complete ? <RefreshCw /> : <Download />}
            {busy
              ? uk
                ? 'Зберігаємо…'
                : 'Saving…'
              : result && result !== 'done'
                ? t.retry
                : complete
                  ? uk
                    ? 'Оновити копії'
                    : 'Update copies'
                  : uk
                    ? 'Зберегти офлайн'
                    : 'Save offline'}
          </button>
        )}
        {!!cards.length && (
          <button
            className="erase"
            onClick={() => setResult(clearCopies() ? undefined : 'quota')}
          >
            <Trash2 />
            {uk ? 'Стерти копії' : 'Clear copies'}
          </button>
        )}
      </div>
      <p role="status">
        {!busy && result && result !== 'done'
          ? message[result]
          : result === 'done' && cards.length > 0
            ? uk
              ? 'Картки збережено на пристрої.'
              : 'Cards saved on this device.'
            : ''}
      </p>
    </section>
  );
}
