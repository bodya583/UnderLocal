import { applyTheme, themeKey } from '../theme';
import { useState } from 'react';
import { Check, Box, Type } from 'lucide-react';
import { useCopy } from './locale';
const themes = ['paper', 'color', 'night'] as const;
export type MapPreference = {
  theme: (typeof themes)[number];
  buildings: boolean;
  labels: boolean;
};
const key = themeKey;
const defaults: MapPreference = {
  theme: 'paper',
  buildings: false,
  labels: true,
};
function read(): MapPreference {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      p &&
      themes.includes(p.theme) &&
      typeof p.buildings === 'boolean' &&
      typeof p.labels === 'boolean'
    )
      return p;
  } catch {}
  return defaults;
}
export function useMapSettings() {
  const [pref, set] = useState(read);
  function change(next: MapPreference) {
    set(next);
    applyTheme(next.theme);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  return [pref, change] as const;
}
function Sample({ theme }: { theme: MapPreference['theme'] }) {
  const [base, park, water, way, block] =
    theme === 'paper'
      ? ['#e8e9e9', '#cddad3', '#b8cad5', '#fff', '#cfd3d5']
      : theme === 'color'
        ? ['#f1ebdc', '#a5ce94', '#82c5ea', '#fff', '#d6cab5']
        : ['#152336', '#23443f', '#09456a', '#546680', '#293d54'];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 110 72"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="110" height="72" fill={base} />
      <path fill={park} d="M0 0H56L36 29 0 24Z" />
      <path
        stroke={water}
        fill="none"
        strokeWidth="17"
        d="M-8 59Q38 38 70 59T118 43"
      />
      <path
        fill={block}
        d="m59 2 17 5-6 15-19-5zm25 9 22 7-8 10-17-6zM14 31l14 2-9 9-14-3zm26 2 12-1-3 12-17-2z"
      />
      <path
        d="M-5 23 114 36 M64 -6 8 81 M89 -6 63 78 M43 21 115 6 M0 8l43 9"
        stroke={way}
        fill="none"
        strokeWidth="4"
      />
      <path
        d="M-7 47 116 18"
        stroke={theme === 'color' ? '#f5b443' : way}
        strokeWidth="6"
      />
      <circle
        cx="54"
        cy="33"
        r="5"
        fill="#0a3cff"
        stroke="white"
        strokeWidth="2"
      />
    </svg>
  );
}
export function MapSettings({
  value,
  change,
}: {
  value: MapPreference;
  change: (v: MapPreference) => void;
}) {
  const ua = useCopy().lang === 'uk';
  return (
    <section className="map-settings">
      <h3>{ua ? 'Карта й оформлення' : 'Map & appearance'}</h3>
      <div className="themes">
        {themes.map((theme, i) => (
          <button
            key={theme}
            data-theme={theme}
            aria-pressed={theme === value.theme}
            onClick={() => change({ ...value, theme })}
          >
            <Sample theme={theme} />
            {theme === value.theme && <Check />}
            {
              (ua
                ? ['Світла', 'Кольорова', 'Темна']
                : ['Light', 'Colour', 'Dark'])[i]
            }
          </button>
        ))}
      </div>
      {(['buildings', 'labels'] as const).map((k, i) => (
        <button
          key={k}
          className="layer-option"
          role="switch"
          aria-checked={value[k]}
          data-layer={k}
          onClick={() => change({ ...value, [k]: !value[k] })}
        >
          {i ? <Type /> : <Box />}
          <span>
            {i
              ? ua
                ? 'Підписи на карті'
                : 'Map labels'
              : ua
                ? 'Будівлі у 3D'
                : '3D buildings'}
            {!i && (
              <small>
                {ua
                  ? 'Нахил карти й умовна висота будівель'
                  : 'Tilted map with illustrative heights'}
              </small>
            )}
          </span>
          <i />
        </button>
      ))}
    </section>
  );
}
