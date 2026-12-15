import '@fontsource-variable/golos-text';
import '@fontsource-variable/manrope';
import './base.css';

export function Brand() {
  return (
    <span className="brand">
      <img
        src="/fynway.png"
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
