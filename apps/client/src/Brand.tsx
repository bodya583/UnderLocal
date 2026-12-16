import '@fontsource-variable/golos-text';
import '@fontsource-variable/manrope';
import './base.css';

// All logo variants live here, including the document icons.
const logos = {
  wordmark: '/fynway-logo-color.svg',
  white: '/fynway-logo-white.svg',
  mark: '/fynway-mark-blue.svg',
  icon: '/fynway-app-icon.svg',
};

export function Brand({
  variant = 'wordmark',
}: {
  variant?: 'wordmark' | 'white' | 'mark' | 'metadata';
}) {
  if (variant === 'metadata')
    return (
      <>
        <link rel="icon" type="image/svg+xml" href={logos.icon} />
        <link rel="apple-touch-icon" href="/fynway-touch.png" />
      </>
    );
  if (variant === 'mark')
    return (
      <img src={logos.mark} alt="" width="34" height="34" draggable={false} />
    );
  return (
    <span className="brand">
      <img
        src={logos[variant]}
        width="527"
        height="95"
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
