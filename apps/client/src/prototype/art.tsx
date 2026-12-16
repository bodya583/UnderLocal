import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy, AlertCircle } from 'lucide-react';
import { useCopy } from './locale';
import artwork from './food.webp';
import showcase from './sprint-food.webp';
import { CategoryArt } from './Controls';

export function Photo({ tile }: { tile: number | null }) {
  const [missing, setMissing] = useState(false);
  const { t } = useCopy();
  if (tile === null || missing)
    return (
      <span className="photo fallback" aria-label={t.noPhoto} role="img">
        <CategoryArt
          kind={
            tile === 2
              ? 'dessert'
              : tile === 0 || tile === 3
                ? 'lunch'
                : 'coffee'
          }
        />
      </span>
    );
  const grid = tile >= 6;
  const pos = grid ? tile - 6 : tile;
  const cols = grid ? 4 : 3;
  return (
    <span className="photo" aria-hidden="true">
      <span>
        <img
          src={grid ? showcase : artwork}
          decoding="async"
          alt=""
          onError={() => setMissing(true)}
          draggable={false}
          style={{
            width: grid ? '400%' : undefined,
            height: grid ? '400%' : undefined,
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
