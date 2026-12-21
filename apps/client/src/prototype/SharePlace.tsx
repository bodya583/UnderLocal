import { Share2, Check } from 'lucide-react';
import { useState } from 'react';
import { useCopy } from './locale';
export function SharePlace({ id, name }: { id: string; name: string }) {
  const { lang } = useCopy(),
    uk = lang === 'uk';
  const [state, show] = useState<'copied' | 'manual'>();
  const url = new URL(
    '/places/' + id,
    document.querySelector<HTMLMetaElement>('meta[name=fynway-share]')
      ?.content || location.origin,
  ).href;
  return (
    <div className="share-place">
      <button
        className="secondary"
        onClick={async () => {
          if (navigator.share)
            try {
              await navigator.share({ title: name, text: name, url });
              return;
            } catch (e) {
              if ((e as Error).name === 'AbortError') return;
            }
          try {
            await navigator.clipboard.writeText(url);
            show('copied');
          } catch {
            show('manual');
          }
        }}
      >
        {state === 'copied' ? <Check /> : <Share2 />}
        {state === 'copied'
          ? uk
            ? 'Посилання скопійовано'
            : 'Link copied'
          : uk
            ? 'Поділитися'
            : 'Share'}
      </button>
      {state === 'manual' && (
        <input
          aria-label={uk ? 'Скопіюйте посилання' : 'Copy link'}
          readOnly
          onFocus={(e) => e.target.select()}
          value={url}
        />
      )}
    </div>
  );
}
