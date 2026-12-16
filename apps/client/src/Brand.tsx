import '@fontsource-variable/golos-text';
import '@fontsource-variable/manrope';
import './base.css';

// All logo variants live here, including the document icons.
const logos = {
  wordmark: '/fynway-logo-color.svg',
  white: '/fynway-logo-white.svg',
  mark: '/fynway-pin-blue.svg',
  whiteMark: '/fynway-pin-white.svg',
  icon: '/fynway-pin-app-icon.svg',
};

export function Brand({
  variant = 'wordmark',
}: {
  variant?: 'wordmark' | 'white' | 'mark' | 'radar' | 'metadata' | 'icon';
}) {
  // Fit the visible artwork inside the dial's original 8.6 × 10.4 marker.
  if (variant === 'radar')
    return (
      <image
        href={logos.whiteMark}
        x="94.115"
        y="89.018"
        width="11.77"
        height="11.637"
        preserveAspectRatio="none"
        aria-hidden="true"
      />
    );
  if (variant === 'metadata')
    return (
      <>
        <link rel="icon" type="image/svg+xml" href={logos.icon} />
        <link rel="apple-touch-icon" href="/fynway-pin-touch.png" />
      </>
    );
  if (variant === 'icon')
    return <img src={logos.icon} alt="Fynway" width="44" height="44" />;
  if (variant === 'mark')
    return (
      <img src={logos.mark} alt="" width="34" height="34" draggable={false} />
    );
  return (
    <span className="brand">
      <img
        className="brand-name"
        src={logos[variant]}
        width="527"
        height="95"
        alt="Fynway"
        fetchPriority="high"
        draggable="false"
      />
      <img
        className="brand-pin"
        src={variant === 'white' ? logos.whiteMark : logos.mark}
        width="95"
        height="95"
        alt=""
        draggable={false}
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
