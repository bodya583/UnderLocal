import coffee from './coffee.svg';
import lunch from './lunch.svg';
import dessert from './dessert.svg';
import breakfast from './breakfast.svg';
import fastfood from './fastfood.svg';

export const artwork = { coffee, lunch, dessert, breakfast, fastfood };
export function FoodIllustration({ kind }: { kind: keyof typeof artwork }) {
  return (
    <span className={'food-art ' + kind} aria-hidden="true">
      <img
        src={artwork[kind]}
        width={180}
        height={180}
        alt=""
        draggable={false}
      />
    </span>
  );
}

// One-colour silhouettes with transparent cutouts for compact filters and fallback icons.
const illustrations = {
  coffee: (
    <>
      <g
        className="steam"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      >
        {[32, 46, 60].map((x) => (
          <path key={x} d={`M${x} 27c-4-5 4-9 0-15`} />
        ))}
      </g>
      <path
        d="M70 44h8a11 11 0 1 1 0 22H66"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
      />
      <path
        fillRule="evenodd"
        d="M15 39h60v13q0 24-23 24H38Q15 76 15 53Zm11 8a2.5 2.5 0 0 0 0 5h38a2.5 2.5 0 0 0 0-5Z"
      />
      <rect x="7" y="82" width="85" height="6" rx="3" />
    </>
  ),
  fastfood: (
    <>
      <path
        fillRule="evenodd"
        d="M12 42C13 25 28 12 50 12s37 13 38 30Zm22-15a2 2 0 0 0 2 4l5-3a2 2 0 0 0-2-4Zm19-6a2 2 0 0 0-2 4l5 2a2 2 0 0 0 2-4Zm11 9a2 2 0 0 0 2 4l4-2a2 2 0 0 0-2-4Z"
      />
      <path
        d="M9 53q8 7 16 0t16 0t17 0t17 0t16 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <rect x="11" y="64" width="78" height="12" rx="6" />
      <path d="M14 82h72q0 10-12 10H26Q14 92 14 82Z" />
    </>
  ),
  dessert: (
    <>
      <path
        d="M65 35q0-14 10-17"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="63" cy="36" r="7.5" />
      <path d="m10 58 80-20v11L10 69Zm0 16 80-20v27H10Z" />
      <rect x="3" y="87" width="94" height="5.5" rx="2.75" />
    </>
  ),
  breakfast: (
    <>
      <path
        fillRule="evenodd"
        d="M9 58C6 44 19 37 25 26C35 7 59 12 66 26C71 36 84 34 88 49C94 72 71 82 51 79C40 77 15 86 9 58ZM28 49a18 18 0 1 0 36 0 18 18 0 1 0-36 0Z"
      />
      <circle cx="46" cy="49" r="12.5" />
      <rect x="6" y="86" width="88" height="5.5" rx="2.75" />
    </>
  ),
  lunch: (
    <>
      <path
        d="M36 31q-6-6 0-12t0-11M53 31q-6-6 0-12t0-11M65 44 88 16"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        fillRule="evenodd"
        d="M6 47a44 12 0 0 1 88 0Q92 83 50 83T6 47ZM16 47a34 6 0 1 0 68 0 34 6 0 1 0-68 0"
      />
      <rect x="26" y="86" width="48" height="6" rx="3" />
    </>
  ),
};
export function CategoryArt({ kind }: { kind: keyof typeof illustrations }) {
  return (
    <span className={'food-art ' + kind} aria-hidden="true">
      <svg viewBox="0 0 100 100" fill="currentColor" focusable="false">
        {illustrations[kind]}
      </svg>
    </span>
  );
}
