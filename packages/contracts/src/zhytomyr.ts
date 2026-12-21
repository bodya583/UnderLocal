// Official menu extracts. Never translate an item price into a bill or invent a pin.
type Choice = [string, number];
type Chain = { name: string; url: string; address: string; items: Choice[] };
const oki = 'https://okidoki.zt.ua/menyu/';
const venues: Chain[] = [
  {
    name: 'Nexx Pizza',
    url: 'https://nexxpizza.com/',
    address: 'майдан Визволення, 8а',
    items: [
      ['Італійська м’ясна · 540 г', 249],
      ['Сторі чіз з горіхами та грушею · 540 г', 275],
      ['Гостра з ананасами та курчам · 590 г', 269],
    ],
  },
  {
    name: 'OKI DOKI',
    url: oki,
    address: 'вул. Домбровського, 17',
    items: [
      ['Піца «5 сирів»', 395],
      ['Рол «Осака» · 240 г', 345],
      ['Акіра рол · 300 г', 340],
      ['Суші бургер з тунцем · 350 г', 380],
    ],
  },
  {
    name: 'OKI DOKI',
    url: oki,
    address: 'вул. Київська, 86',
    items: [
      ['Чіз бургер', 209],
      ['Сирні палички', 260],
      ['Айран', 45],
      ['Суші бургер з тунцем · 350 г', 380],
    ],
  },
  {
    name: 'Fiche Pizza',
    url: 'https://fichepizza.com.ua/zhytomyr/',
    address: 'вул. Театральна, 3',
    items: [
      ['Картопля фрі з курячим попкорном та сиром · 250 г', 149],
      ['Кріспбургер', 189],
      ['Курячий попкорн', 159],
    ],
  },
  ...[
    'майдан Перемоги, 3',
    'вул. Київська, 77',
    'площа Житній ринок, 1',
    'просп. Миру, 15-А',
  ].map((address) => ({
    name: 'Час Поїсти',
    url: 'https://chaspoisty.com/',
    address,
    items: [],
  })),
];

const pins = [
  [50.2757358, 28.6463686],
  [50.2676252, 28.6552674],
  [50.2620837, 28.678962],
  [50.2566102, 28.6605835],
  [50.2566464, 28.6592166],
  [50.2667549, 28.6851408],
  [50.255968, 28.6727587],
  [50.2782639, 28.6359206],
];
export const localVenues = venues.map((v, i) => ({
  ...v,
  id: '41000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
  point: { lat: pins[i][0], lng: pins[i][1] },
}));
export const localVenue = (id: string) => localVenues.find((v) => v.id === id);
