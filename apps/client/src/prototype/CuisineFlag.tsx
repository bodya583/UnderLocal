import { Globe2 } from 'lucide-react';
import type { Feature } from '@underlocal/contracts/fynway';

function star(x: number, y: number, r: number, key: number) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * i) / 5 - Math.PI / 2,
      d = i % 2 ? r * 0.39 : r;
    return [x + d * Math.cos(a), y + d * Math.sin(a)].join(',');
  });
  return <polygon key={key} points={points.join(' ')} />;
}
const red = '#d82535';
const flags: Partial<Record<Feature, React.ReactNode>> = {
  ukrainian: (
    <>
      <path fill="#0662bf" d="M0 0h30v10H0z" />
      <path fill="#ffd600" d="M0 10h30v10H0z" />
    </>
  ),
  italian: (
    <>
      <path fill="#009246" d="M0 0h10v20H0z" />
      <path fill="#ce2b37" d="M20 0h10v20H20z" />
    </>
  ),
  french: (
    <>
      <path fill="#002395" d="M0 0h10v20H0z" />
      <path fill="#ed2939" d="M20 0h10v20H20z" />
    </>
  ),
  japanese: <circle cx="15" cy="10" r="6" fill="#bc002d" />,
  georgian: (
    <path
      stroke={red}
      d="M0 10h30M15 0v20M4 4h4M6 2v4m16-2h4m-2-2v4M4 16h4m-2-2v4m16-2h4m-2-2v4"
      strokeWidth="2"
    />
  ),
  american: (
    <>
      <path
        stroke="#b22234"
        strokeWidth="1.55"
        d="M0 .77h30M0 3.85h30M0 6.93h30M0 10h30M0 13.08h30M0 16.16h30M0 19.23h30"
      />
      <path fill="#3c3b6e" d="M0 0h13v10.8H0z" />
      <path
        stroke="#fff"
        strokeDasharray="1 1.5"
        d="M1 2h11M2 4h10M1 6h11M2 8h10"
      />
    </>
  ),
  mexican: (
    <>
      <path fill="#006847" d="M0 0h10v20H0z" />
      <path fill="#ce1126" d="M20 0h10v20H20z" />
      <circle cx="15" cy="10" r="2.6" fill="#976536" stroke="#568659" />
    </>
  ),
  turkish: (
    <>
      <path fill="#e30a17" d="M0 0h30v20H0z" />
      <circle cx="12" cy="10" r="5" fill="white" />
      <circle cx="13.5" cy="10" r="4" fill="#e30a17" />
      <g fill="#fff">{star(19, 10, 2.8, 0)}</g>
    </>
  ),
  indian: (
    <>
      <path fill="#ff9933" d="M0 0h30v6.67H0z" />
      <path fill="#138808" d="M0 13.33h30V20H0z" />
      <circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" />
      <circle cx="15" cy="10" r="1" fill="#000080" />
    </>
  ),
  chinese: (
    <>
      <path fill="#de2910" d="M0 0h30v20H0z" />
      <g fill="#ffde00">
        {star(5, 5, 3.2, 0)}
        {[2, 4, 7, 9].map((y, i) =>
          star(i === 0 || i === 3 ? 10 : 12, y, 1, i),
        )}
      </g>
    </>
  ),
  thai: (
    <>
      <path fill="#a51931" d="M0 0h30v3.33H0zM0 16.67h30V20H0z" />
      <path fill="#2d2a4a" d="M0 6.67h30v6.66H0z" />
    </>
  ),
  korean: (
    <>
      <g transform="rotate(33 15 10)">
        <circle cx="15" cy="10" r="5" fill="#cd2e3a" />
        <path
          fill="#0047a0"
          d="M10 10a5 5 0 0 0 10 0a2.5 2.5 0 0 0-5 0a2.5 2.5 0 0 1-5 0"
        />
      </g>
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          stroke="#222"
          transform={
            'translate(' +
            (i % 2 ? 24 : 6) +
            ' ' +
            (i > 1 ? 15 : 5) +
            ') rotate(' +
            (i === 0 || i === 3 ? 33 : -33) +
            ')'
          }
          d="M-1.5-2v4M0-2v4M1.5-2v4"
        />
      ))}
    </>
  ),
};
export function CuisineFlag({ code }: { code: Feature }) {
  return flags[code] ? (
    <svg className="cuisine-flag" viewBox="0 0 30 20" aria-hidden="true">
      {flags[code]}
    </svg>
  ) : (
    <Globe2 aria-hidden="true" className="region-mark" />
  );
}
