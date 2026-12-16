import { useEffect, useState } from 'react';
import { Locale, useCopy } from '../prototype/locale';
import { PreferencesButton } from '../PreferencesButton';
import type { Health } from '@underlocal/contracts';

const copy = {
  uk: [
    'Зв’язок із API',
    'Перевіряємо…',
    'API доступний',
    'API недоступний',
    'Повторити',
    'Приклади закладів',
    'Робочий режим',
  ],
  en: [
    'API connection',
    'Checking…',
    'API available',
    'API unavailable',
    'Retry',
    'Sample data',
    'Live mode',
  ],
};
export function Diagnostics() {
  return (
    <Locale>
      <ConnectionStatus />
    </Locale>
  );
}
function ConnectionStatus() {
  const { lang: language } = useCopy();
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<
    'checking' | 'failed' | Health['data']['mode']
  >('checking');
  const t = copy[language];
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const result: Health = await res.json();
        const { mode, status } = result.data;
        if (status !== 'ok' || (mode !== 'demo' && mode !== 'live'))
          throw Error();
        if (!controller.signal.aborted) setStatus(mode);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('failed');
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <section className="check-api" lang={language}>
      <PreferencesButton />
      <h1>{t[0]}</h1>
      <p role="status" data-status={status}>
        {status === 'checking'
          ? t[1]
          : status === 'failed'
            ? t[3]
            : t[2] + ' · ' + t[status === 'demo' ? 5 : 6]}
      </p>
      <button
        disabled={status === 'checking'}
        onClick={() => {
          setStatus('checking');
          retry(attempt + 1);
        }}
      >
        {t[4]}
      </button>
    </section>
  );
}
