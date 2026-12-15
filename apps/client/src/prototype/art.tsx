const paths = {
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17',
  right: 'M4 12h16m-7-7 7 7-7 7',
  left: 'M20 12H4m7-7-7 7 7 7',
  up: 'M5 19 19 5M6 5h13v13',
  close: 'm5 5 14 14M5 19 19 5',
  check: 'm4 12 5 5L20 6',
  target:
    'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v4m0 14v4M1 12h4m14 0h4m-8 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  lab: 'M8 2h8M9 2v7L3 19q-1 3 2 3h14q3 0 2-3L15 9V2M7 13q3-2 5 0t5 0',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
  filter:
    'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  home: 'M3 10 12 2l9 8v11h-6v-7H9v7H3Z',
  reset: 'M4 5v6h6M4 11a8.5 8.5 0 1 1 2 7',
  menu: 'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5Q16 3 12 6v15',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.2',
};
export function Icon({
  name,
  size = 21,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <span className="wordmark">
      <svg
        aria-hidden="true"
        viewBox="0 0 44 48"
        width="41"
        fill="currentColor"
      >
        <path d="M4 20a18 18 0 1 1 36 0c0 10-11 22-16 26q-2 2-4 0C15 42 4 30 4 20Z" />
        <path
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          d="M16 10v8q0 4 5 4t5-4v-8m-5 0v23"
        />
      </svg>
      Fynway
    </span>
  );
}

function Coffee() {
  return (
    <g transform="rotate(-9 60 60)">
      <ellipse
        cx="59"
        cy="94"
        rx="39"
        ry="7"
        fill="#cf8351"
        stroke="none"
        opacity=".36"
      />
      <ellipse cx="58" cy="88" rx="44" ry="10" fill="#fffaf2" />
      <path
        fill="#628aff"
        fillRule="evenodd"
        d="M81 48q26-8 24 10-1 15-28 18l1-9q16-2 18-8 3-7-13-3Z"
      />
      <path fill="#537bff" d="M23 44q-1 40 24 45 41 8 41-45Z" />
      <path
        fill="#2851d1"
        stroke="none"
        d="M40 85q29 3 36-31l10-6q-2 35-20 39-14 4-26-2"
      />
      <ellipse cx="55.5" cy="44" rx="32.5" ry="11" fill="#fffcf4" />
      <ellipse
        cx="55.5"
        cy="46"
        rx="26"
        ry="7.8"
        fill="#9e542f"
        strokeWidth="2"
      />
      <path
        stroke="none"
        fill="#ffe4b6"
        d="M56 52q-18-6-10-9 6-2 10 2 7-5 11-2 5 3-11 9"
      />
      <path d="M36 63q1 7 6 10" stroke="white" strokeWidth="4" fill="none" />
      <path
        d="M48 27c-9-9 7-10 0-18M61 26c-6-6 7-9 2-16M79 20l5-6M84 27l8-2"
        fill="none"
      />
    </g>
  );
}
function Lunch() {
  return (
    <g transform="rotate(7 60 60)">
      <ellipse
        cx="61"
        cy="98"
        rx="41"
        ry="6"
        fill="#bb712e"
        stroke="none"
        opacity=".35"
      />
      <path fill="#f89a41" d="M19 79q-1 20 17 20h48q17 0 17-20Z" />
      <path fill="#964a34" d="M24 67Q11 70 18 81q6 6 35 4l38-1q20-2 11-14Z" />
      <path fill="#ffdf55" d="m21 64 79 1-8 6-25 1-15 10-14-10-14 1Z" />
      <path fill="#f46142" d="M21 55q-8 12 5 13h67q17-3 6-15Z" />
      <path
        fill="#8ecf61"
        d="M20 46q-16 14 1 15 9 0 13-5 12 13 23 2 12 10 22-1 10 8 18 4 15-2 1-16Z"
      />
      <path fill="#ffb454" d="M17 48c3-37 79-45 86 0q-2 5-43 4-39 1-43-4Z" />
      <path d="M32 38q3-6 13-9" fill="none" stroke="#fff3d3" strokeWidth="4" />
      <path
        fill="none"
        strokeWidth="2.5"
        d="m53 25 2 2m13 0 4-1m7 8 3 2m-22 2 3-1m-20 5 3-1m-14 35h4m44 1h6"
      />
    </g>
  );
}
function Dessert() {
  return (
    <g transform="rotate(-7 60 60)">
      <ellipse
        cx="59"
        cy="96"
        rx="43"
        ry="6"
        fill="#47906a"
        stroke="none"
        opacity=".35"
      />
      <path fill="#ffce7a" d="m17 54 84-2-6 41q-34 8-75-1Z" />
      <path fill="#fffaf0" d="M19 70q41 4 79 0l-1 10q-40 5-78-1Z" />
      <path
        fill="#ff98ac"
        d="m16 51 57-21q21 1 29 20l-1 9q-3 9-10 4-3-2-5 3-5 9-10-1-3-8-9-2-8 6-13-1-6-4-10 2-5 5-10-1-2-4-8-1-10 4-10-11Z"
      />
      <path fill="#ffbecd" d="m16 51 57-21q21 1 29 20-44 6-86 1Z" />
      <path
        fill="#fffdf2"
        d="M54 44q-7-5 2-11 0-8 8-9 7-4 7-10 13 9 10 17 13 11 3 13Z"
      />
      <path
        fill="none"
        strokeWidth="2.4"
        d="M57 33q10 2 14-4m0 10q8 0 10-8M33 86l3 1m30 1h3m14-2 3-1"
      />
      <circle cx="54" cy="29" r="12" fill="#f7524c" />
      <path d="M53 17q-1-9 11-11" fill="none" />
      <path d="M47 28q0-3 4-4" stroke="white" fill="none" />
    </g>
  );
}
export function Food({ kind }: { kind: string }) {
  return (
    <svg
      className={'food ' + kind}
      viewBox="0 0 120 120"
      aria-hidden="true"
      stroke="#192239"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3.4"
    >
      {kind === 'coffee' ? (
        <Coffee />
      ) : kind === 'lunch' ? (
        <Lunch />
      ) : kind === 'dessert' ? (
        <Dessert />
      ) : (
        <circle cx="60" cy="60" r="36" fill="white" />
      )}
    </svg>
  );
}

export function Paper() {
  return (
    <svg
      className="paper"
      viewBox="0 0 400 800"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        fill="white"
        d="M35 14C127 3 195 32 308 14Q398-1 389 85C379 194 400 255 387 377S389 587 390 663Q398 793 352 789C245 778 159 802 86 784Q5 766 10 705C17 584 1 531 12 443S3 264 11 177Q4 19 35 14Z"
      />
    </svg>
  );
}
