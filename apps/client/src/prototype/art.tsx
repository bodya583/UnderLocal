import type { ReviewedPhoto } from '@underlocal/contracts/fynway';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, AlertCircle, ImageOff } from 'lucide-react';
import { useCopy } from './locale';
import artwork from './food.webp';
import showcase from './sprint-food.webp';
import districts from './districts.webp';
import { CategoryArt } from './Controls';

function ManagedPhoto({
  media,
  large,
}: {
  media: ReviewedPhoto;
  large: boolean;
}) {
  const { lang, t } = useCopy();
  const [missing, fail] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const { width, height, assetId, alt } = media;
  const path = '/api/media/' + assetId;
  const translated = lang !== alt.lang && alt.translation;
  const previewWidth = Math.max(
    1,
    Math.round(width * Math.min(1, 320 / Math.max(width, height))),
  );
  useEffect(() => {
    if (missing) return;
    const channel =
      'BroadcastChannel' in window
        ? new BroadcastChannel('fynway-photos')
        : null;
    if (channel)
      channel.onmessage = (e) => {
        if (e.data === assetId) fail(true);
      };
    const refresh = () => {
      const image = img.current;
      if (
        document.hidden ||
        !image?.naturalWidth ||
        !image.getClientRects().length
      )
        return;
      // On returning to the tab, check whether the published version still references this photo.
      fetch(path + '/preview', { method: 'HEAD', cache: 'no-store' })
        .then((res) => {
          if (res.status === 404 || res.status === 403) fail(true);
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', refresh);
    return () => {
      channel?.close();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [assetId, path, missing]);
  if (missing)
    return (
      <span className="photo fallback" role="img" aria-label={t.noPhoto}>
        <ImageOff aria-hidden="true" />
      </span>
    );
  return (
    <span className="photo managed">
      <img
        ref={img}
        alt={translated || alt.original}
        lang={translated ? lang : alt.lang}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => fail(true)}
        src={path + '/preview'}
        srcSet={
          previewWidth < width
            ? path +
              '/preview ' +
              previewWidth +
              'w, ' +
              path +
              '/picture ' +
              width +
              'w'
            : undefined
        }
        sizes={large ? '(max-width: 600px) 90vw, 560px' : '112px'}
      />
    </span>
  );
}
export function Photo({
  tile,
  fallback,
  media,
  large = false,
}: {
  tile: number | null;
  fallback?: 'coffee' | 'lunch' | 'dessert';
  media?: ReviewedPhoto;
  large?: boolean;
}) {
  const [missing, setMissing] = useState(false);
  const { t } = useCopy();
  if (media)
    return <ManagedPhoto key={media.assetId} media={media} large={large} />;
  if (tile === null || missing)
    return (
      <span className="photo fallback" aria-label={t.noPhoto} role="img">
        <CategoryArt
          kind={
            fallback ??
            (tile === 2
              ? 'dessert'
              : tile === 0 || tile === 3
                ? 'lunch'
                : 'coffee')
          }
        />
      </span>
    );
  const [image, pos, cols, rows] =
    tile >= 22
      ? ([districts, tile - 22, 3, 3] as const)
      : tile >= 6
        ? ([showcase, tile - 6, 4, 4] as const)
        : ([artwork, tile, 3, 2] as const);
  return (
    <span className="photo" aria-hidden="true">
      <span>
        <img
          src={image}
          decoding="async"
          alt=""
          onError={() => setMissing(true)}
          draggable={false}
          style={{
            width: 100 * cols + '%',
            height: 100 * rows + '%',
            left: -100 * (pos % cols) + '%',
            top: -100 * Math.floor(pos / cols) + '%',
          }}
        />
      </span>
    </span>
  );
}
export function Tool({
  label,
  children,
  onClick,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className="icon"
      aria-label={label}
      data-tip={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export function CopyAddress({ address }: { address: string }) {
  const { t } = useCopy();
  const [state, change] = useState<'copied' | 'copyError' | null>(null);
  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => change(null), 2600);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <span className="copy">
      <Tool
        label={t.copy}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(address);
            change('copied');
          } catch {
            change('copyError');
          }
        }}
      >
        {state === 'copied' ? <Check /> : <Copy />}
      </Tool>
      {state && (
        <span role="status" className="toast">
          {state === 'copied' ? <Check /> : <AlertCircle />}
          {t[state]}
        </span>
      )}
    </span>
  );
}
