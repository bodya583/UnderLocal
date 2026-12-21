import { useCopy } from './locale';
import { memo } from 'react';
import { Landmark, Trees, TrainFront, Drama } from 'lucide-react';

// A local, deliberately schematic city. Coordinates are drawing units only.
// Each district has its own orientation and block sizes. Repeating vector
// tiles keep the street texture inexpensive while panning.
function Blocks({
  id,
  angle,
  scale,
}: {
  id: string;
  angle: number;
  scale: number;
}) {
  return (
    <pattern
      id={id}
      patternUnits="userSpaceOnUse"
      width="224"
      height="168"
      patternTransform={'rotate(' + angle + ') scale(' + scale + ')'}
    >
      <rect width="224" height="168" fill="var(--land)" />
      <path
        fill="var(--block)"
        d="M7 7h46v9H18v18H7zm52 1h34v16H80v-5H59zM8 46h11v17h34v10H8zm78-16h8v43H62V52h9v12h15zM28 25h19v9H28zm6 13h27v9H34zM110 7h41v8h-32v37h-9zm24 14h19v19h-19zM111 60h10v8h23v10h-33zm26-15h16v12h-16zm27-39h52v11h-28v10h-24zm44 16h9v38h-9zM166 36h32v8h-32zm0 17h20v17h31v10h-51zM6 92h32v12H16v18H6zm38-1h49v10H54v19H44zm38 14h11v54H70v-11h12zM8 130h12v19h42v11H8zm20-17h10v19H28zm22 15h22v10H50zm60-33h23v11h-13v11h-10zm31 0h39v16h-39zm46 0h29v11h-29zm20 19h10v44h-44v-8h34zM110 126h33v9h-23v15h34v9h-44zm48-11h11v32h-11zm19 0h21v16h-21zm0 21h23v8h-23z"
      />
      <path
        fill="var(--yard)"
        d="M23 48h7v12h-7zM45 52h15v9H45zm141-5h14v18h-14zm-76 68h29v8h-29zM55 106h21v18H55zM129 48h7v16h-7z"
      />
      <path
        fill="none"
        stroke="var(--alley)"
        strokeWidth="2.4"
        d="M0 83H101L103 87H224M157 0V86M22 39H81M41 85V145M86 143H12M112 121H149L168 132H200M161 31H208"
      />
      <path
        fill="none"
        stroke="var(--street)"
        strokeWidth="5"
        d="M0 0H224V168H0ZM101 0V168M0 168H224M0 0V168M0 84H101L108 87H224"
      />
    </pattern>
  );
}
const river =
  'M-240 320C14 338 -54 526 84 563S160 706 298 694Q385 684 424 761T542 842Q712 851 742 965T1140 946';
const avenues = [
  'M-230 481L142 421Q171 416 207 432L295 475L392 440Q422 429 434 407L486 307Q494 286 513 279L773 183L1200 29',
  'M-103 86L309 226L481 285L634 332L932 395L1158 490',
  'M135 1090L218 716L295 475L334 344L395 138L487 -181',
  'M-50 -200L157 176L263 349Q287 392 329 401L407 424L510 473L601 519L715 572L1113 751',
  'M716 -200L661 58L603 243L566 311L539 410L510 473L450 623L407 738L314 1000',
  'M-152 900L55 750L235 618L394 531L510 473L710 398L1114 254',
  'M805 -120L794 101L773 183L727 349L710 398L678 552Q656 644 689 690L878 937',
  'M44 923Q325 823 450 623L678 552L1170 454',
  'M-119 282L149 218L308 226L598 124L814 83L1188 135',
  'M-129 12L41 224L212 435L273 565L455 623L667 703L1177 817',
  'M27 -309L52 86L75 214L159 423L184 583L237 616L286 837L316 1026',
  'M-235 586L215 654L452 623L601 519L636 329L765 -69',
  'M318 -181L395 138L495 282L724 357L976 60',
  'M883 -129L911 96L865 268L805 371L780 587L825 750L956 901',
  'M-394 -114L126 46L395 138L613 193L900 133L1244 61',
];
const major = [0, 2, 3, 4, 5, 6, 7];
const parks =
  'M-52 326L72 299L129 399L85 410L151 533L255 534L223 651L91 616L-81 538ZM298 596L381 554L431 619L399 709L296 683ZM381 756L443 653L525 682L550 729L662 740L700 903L427 900ZM674 56L771 39L774 149L644 172ZM776 622L854 656L916 635V810L846 790ZM120 44L180 38L191 91L141 80ZM-20 745L114 663L163 758L117 828L-60 857Z';
const trails =
  'M66 329L29 371L65 416L80 354L52 346L11 397L32 477L100 523L159 571L215 606L146 598L171 553L204 634M321 633L377 579L400 650L349 666L384 600M410 756L487 733L465 680L547 764L610 781L659 841L543 792L516 758L526 706M659 153L745 63L747 137L680 81M810 651L892 771L847 739L865 670M0 831L123 714';
function Streets() {
  return (
    <svg
      className="streets"
      viewBox="-225 -210 1350 1260"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <Blocks id="west" angle={-14} scale={0.78} />
        <Blocks id="east" angle={13} scale={0.97} />
        <Blocks id="north" angle={-21} scale={0.84} />
        <Blocks id="centre" angle={17} scale={0.83} />
        <Blocks id="south" angle={-26} scale={0.93} />
        <pattern
          id="trees"
          width="41"
          height="38"
          patternUnits="userSpaceOnUse"
        >
          <path
            fill="var(--copse)"
            d="M4 2l12 3 1 10-9 1-5-6zm23 6 6-6 7 6-3 10-7-1zM11 28l7-9 10 1 2 8-12 8zM1 32l6-11 5 11zm30-2 4-6 4 7-6 5z"
          />
        </pattern>
        <path id="arteries" d={major.map((i) => avenues[i]).join(' ')} />
      </defs>
      <path fill="url(#west)" d="M-230-218H1130V1059H-230Z" />
      <path fill="url(#east)" d="M718-218H1132V926L701 710L510 473Z" />
      <path
        fill="url(#north)"
        d="M-230 -218H720L630 235L495 284L307 228L-230 25Z"
      />
      <path
        fill="url(#centre)"
        d="M-110 82L309 226L634 332L503 486L307 479L226 432L152 421Z"
      />
      <path
        fill="url(#south)"
        d="M235 618L394 531L510 473L678 552L450 623L364 739L421 1060H-230V970Z"
      />
      <path fill="var(--park)" d={parks} />
      <path fill="url(#trees)" opacity=".55" d={parks} />
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={river} stroke="var(--park)" strokeWidth="112" />
        <path d={river} stroke="url(#trees)" strokeWidth="100" />
        <path d={trails} stroke="var(--trail)" strokeWidth="2.2" />
        <path d={river} stroke="var(--bank)" strokeWidth="60" />
        <path d={river} stroke="var(--water)" strokeWidth="54" />
        <path d={avenues.join(' ')} stroke="var(--land)" strokeWidth="10" />
        <path d={avenues.join(' ')} stroke="var(--minor)" strokeWidth="6" />
        <use href="#arteries" stroke="var(--land)" strokeWidth="14" />
        <use href="#arteries" stroke="var(--road)" strokeWidth="10" />
        <use href="#arteries" stroke="var(--median)" strokeWidth="1.5" />
        {[
          [296, 474],
          [510, 473],
          [677, 552],
          [394, 138],
          [772, 183],
          [409, 425],
          [71, 211],
        ].map(([x, y]) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="10"
            fill="var(--park)"
            stroke="var(--road)"
            strokeWidth="6"
          />
        ))}
        <path
          d="M970 -260L886 146L930 374L872 625Q853 709 1031 1000"
          stroke="var(--minor)"
          strokeWidth="6"
        />
        <path
          d="M970 -260L886 146L930 374L872 625Q853 709 1031 1000"
          stroke="var(--land)"
          strokeDasharray="4 5"
          strokeWidth="3"
        />
      </g>
    </svg>
  );
}
const roads: [number, number, number, string][] = [
  [36, 9, 18, 'вул. Лесі Українки'],
  [84, 20, -20, 'вул. Грушевського'],
  [14, 17, 18, 'вул. Перемоги'],
  [39, 31, -73, 'вул. Соборна'],
  [58, 32, -20, 'вул. Київська'],
  [76, 40, 12, 'вул. Київська'],
  [20, 44, 49, 'вул. Покровська'],
  [24, 51, 24, 'вул. Чуднівська'],
  [49, 53, 25, 'вул. Велика Бердичівська'],
  [70, 50, -20, 'вул. Бориса Лятошинського'],
  [36, 66, -28, 'вул. Фещенка-Чопівського'],
  [87, 58, -79, 'вул. Східна'],
  [56, 71, -17, 'вул. Довженка'],
  [81, 81, 13, 'вул. Шевченка'],
  [8, 80, -36, 'вул. Чуднівська'],
  [53, 77, 21, 'бульв. Старий'],
  [11, 61, 17, 'Тетерів'],
  [39, 83, 8, 'Тетерів'],
];
export const Cartography = memo(function Cartography() {
  const { lang, t } = useCopy();
  const uk = lang === 'uk';
  return (
    <div className="cartography" aria-hidden="true">
      <Streets />
      {roads.map(([x, y, angle, label], i) => (
        <span
          className={'street-label ' + (label === 'Тетерів' ? 'river' : '')}
          key={i}
          style={{
            left: x + '%',
            top: y + '%',
            transform: 'translate(-50%,-50%) rotate(' + angle + 'deg)',
          }}
        >
          {label}
        </span>
      ))}
      <span className="district">{t.city}</span>
      <span className="poi north">
        <Landmark />
        {uk ? 'Музей' : 'Museum'}
      </span>
      <span className="poi theatre">
        <Drama />
        {uk ? 'Театр' : 'Theatre'}
      </span>
      <span className="poi station">
        <TrainFront />
        {uk ? 'Вокзал' : 'Station'}
      </span>
      <span className="poi park">
        <Trees />
        {uk ? 'Шодуарівський' : 'Shoduar'}
        <br />
        {uk ? 'парк' : 'Park'}
      </span>
      <span className="poi grove">
        <Trees />
        {uk ? 'Сквер' : 'Square'}
      </span>
    </div>
  );
});
