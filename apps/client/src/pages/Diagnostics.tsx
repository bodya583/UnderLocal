import { useEffect, useState } from 'react';
import type { Health } from '@underlocal/contracts';

const copy = {
  uk: [
    'Зв’язок із API',
    'Перевіряємо…',
    'API доступний',
    'API недоступний',
    'Повторити',
    'Демонстраційні дані',
    'Робочий режим',
  ],
  en: [
    'API connection',
    'Checking…',
    'API available',
    'API unavailable',
    'Retry',
    'Demo data',
    'Live mode',
  ],
};
export function Diagnostics() {
  const [language, setLanguage] = useState<'uk' | 'en'>('uk');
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
    <section lang={language} style={{ fontFamily: 'system-ui', padding: 20 }}>
      <button
        style={{ minHeight: 48, minWidth: 64 }}
        onClick={() => setLanguage(language === 'uk' ? 'en' : 'uk')}
      >
        {language === 'uk' ? 'English' : 'Українська'}
      </button>
      <h1>{t[0]}</h1>
      <p role="status">
        {status === 'checking'
          ? t[1]
          : status === 'failed'
            ? t[3]
            : t[2] + ' · ' + t[status === 'demo' ? 5 : 6]}
      </p>
      <button
        style={{ minHeight: 48 }}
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
