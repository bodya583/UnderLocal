import '@fontsource-variable/golos-text';
import '@fontsource-variable/manrope';
import './base.css';

// Логотип і шрифти з дизайну Fynway (гілка codex/fynway-mvp).
export function Brand() {
  return (
    <span className="brand">
      <img
        className="brand-name"
        src="/fynway-logo-color.svg"
        width="527"
        height="95"
        alt="Fynway"
        fetchPriority="high"
        draggable={false}
      />
      <img
        className="brand-pin"
        src="/fynway-pin-blue.svg"
        width="95"
        height="95"
        alt=""
        draggable={false}
      />
    </span>
  );
}
