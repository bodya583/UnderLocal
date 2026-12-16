import '@fontsource-variable/golos-text';
import '@fontsource-variable/manrope';
import './base.css';

// All logo variants live here, including the document icons.
const wordmark = '/fynway.png';
const icon = '/icon.png';

export function Brand({
  variant = 'wordmark',
}: {
  variant?: 'wordmark' | 'mark' | 'metadata';
}) {
  if (variant === 'metadata')
    return (
      <>
        <link rel="icon" href={icon} />
        <link rel="apple-touch-icon" href={icon} />
        <link rel="preload" as="image" href={wordmark} fetchPriority="high" />
      </>
    );
  if (variant === 'mark')
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
        <path d="M7 10 10 5Q12 2 16 2H28C34 2 31 10 25 10H16C12 10 11 14 7 14Q4 14 7 10M2 24 5 19Q7 16 12 16H23C29 16 26 24 20 24H12C8 24 8 30 3 30Q-2 30 2 24" />
      </svg>
    );
  return (
    <span className="brand">
      <img
        src={wordmark}
        width="1600"
        height="533"
        alt="Fynway"
        fetchPriority="high"
        draggable="false"
      />
    </span>
  );
}
export function Loader() {
  return (
    <div className="splash" role="status" aria-label="Завантажуємо Fynway">
      <Brand />
      <div className="load-bar" />
    </div>
  );
}
