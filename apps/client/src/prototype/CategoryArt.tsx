// Matching silhouettes in a 120-unit grid, shared by the chooser and filters.
function Cup() {
  return (
    <>
      <g
        className="steam"
        fill="none"
        stroke="var(--paper)"
        strokeWidth="4.5"
        strokeLinecap="round"
      >
        <path d="M36 34C27 25 43 23 36 14" />
        <path d="M55 32C44 21 62 18 55 8" />
        <path d="M74 34C65 25 81 23 74 14" />
      </g>
      <path
        fill="none"
        stroke="var(--ice)"
        strokeWidth="10"
        d="M86 52h10a14 14 0 1 1 0 28H83"
      />
      <path
        fill="var(--paper)"
        d="M14 43Q14 40 18 40H91Q95 40 95 44V56Q95 87 70 96H39Q14 88 14 56Z"
      />
      <path fill="var(--ice)" d="M14 50Q14 87 39 96H70Q38 91 32 50Z" />
      <rect fill="var(--ink)" x="19" y="45" width="71" height="8" rx="4" />
      <path
        fill="var(--blue)"
        d="M54 83 44 73C36 64 48 57 54 65C60 57 72 64 64 73Z"
      />
      <path fill="var(--ice)" d="M7 99H103Q99 109 86 109H24Q11 109 7 99Z" />
    </>
  );
}

function Burger() {
  return (
    <>
      <path
        fill="var(--paper)"
        d="M10 48C10 27 33 14 60 14S110 27 110 48Q110 52 105 52H15Q10 52 10 48Z"
      />
      <path
        fill="var(--ice)"
        d="M10 48C10 34 19 25 34 19Q24 27 24 42H109L110 48Q110 52 105 52H15Q10 52 10 48Z"
      />
      <path
        fill="none"
        stroke="var(--blue)"
        strokeLinecap="round"
        strokeWidth="4.5"
        d="M34 34l4-4M54 24l5 2M77 27l4 4M59 38l4-3M91 38l4 2"
      />
      <path
        fill="none"
        stroke="var(--sky)"
        strokeWidth="9"
        strokeLinecap="round"
        d="M11 63Q19 54 27 61T44 61T60 61T77 61T94 61Q101 55 109 62"
      />
      <rect x="9" y="71" width="102" height="18" rx="9" fill="var(--ink)" />
      <path fill="var(--paper)" d="M18 70H99L80 84Q77 86 74 84L56 75H18Z" />
      <path fill="var(--ice)" d="M12 93H108Q106 109 91 109H29Q14 109 12 93Z" />
      <path
        fill="var(--paper)"
        d="M24 93H108Q106 101 98 101H34Q27 101 24 93Z"
      />
    </>
  );
}

function Cake() {
  return (
    <>
      <path
        fill="var(--ice)"
        d="M11 60 106 48V99Q106 107 99 107H15Q11 107 11 103Z"
      />
      <path fill="var(--paper)" d="M11 64H91V107H15Q11 107 11 103Z" />
      <path fill="var(--ink)" d="M11 70H106V80H11ZM11 89H106V99H11Z" />
      <path
        fill="var(--sky)"
        d="M11 60 90 36 106 48V70a6 6 0 0 1-12 0V64H62V75a6 6 0 0 1-12 0V64H11Z"
      />
      <path
        fill="var(--paper)"
        d="M10 56 75 32Q98 32 107 50L108 57Q108 60 104 60H42V71a6 6 0 1 1-12 0V60H13Q10 60 10 56Z"
      />
      <path fill="var(--ice)" d="M10 56 75 32Q96 32 106 49H36Z" />
      <path
        fill="none"
        stroke="var(--ink)"
        strokeWidth="4"
        strokeLinecap="round"
        d="M70 31Q69 16 85 10"
      />
      <path fill="var(--sky)" d="M72 18Q57 20 52 7Q66 4 72 18" />
      <circle fill="var(--ink)" cx="69" cy="34" r="12" />
      <path
        d="M63 33q1-4 5-5"
        fill="none"
        stroke="var(--ice)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  );
}

export function CategoryArt({ kind }: { kind: string }) {
  return (
    <span className={'food-art ' + kind} aria-hidden="true">
      <svg viewBox="0 0 120 120" focusable="false">
        {kind === 'coffee' ? (
          <Cup />
        ) : kind === 'dessert' ? (
          <Cake />
        ) : (
          <Burger />
        )}
      </svg>
    </span>
  );
}
