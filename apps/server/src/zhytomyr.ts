import { type Draft } from '@underlocal/contracts/editor';
import { type Text } from '@underlocal/contracts/fynway';

// Public leads only. Never infer evidence, publication, or media rights.
const uk = (original: string, translation: string | null = null): Text => ({
  original,
  lang: 'uk',
  translation,
});
const restaurant = uk('Ресторан', 'Restaurant');
const lunch = ['lunch'];
const chocolate = 'https://www.chocolate.lviv.ua/company/chocolate-shops';
const chas = 'https://chaspoisty.com/';

function workshop(address: string, late: boolean): Draft {
  return {
    name: uk('Львівська майстерня шоколаду', 'Lviv Handmade Chocolate'),
    kind: uk('Кав’ярня-кондитерська', 'Chocolate café'),
    address: uk(address),
    categoryKeys: ['coffee', 'dessert'],
    website: chocolate,
    hours: Array.from({ length: 7 }, (_, i) => ({
      weekday: i + 1,
      state: 'intervals',
      intervals: [
        {
          start: '09:00',
          end: late && (i === 4 || i === 5) ? '22:00' : '21:00',
          endDayOffset: 0,
        },
      ],
    })),
  };
}

function canteen(address: string): Draft {
  return {
    name: uk('Час Поїсти'),
    kind: uk('Заклад самообслуговування', 'Self-service restaurant'),
    address: uk(address),
    categoryKeys: lunch,
    website: chas,
  };
}

type Lead = {
  id: string;
  draft: Draft;
  note: { uk: string; en: string };
  map?: string;
};
const locationNote = {
  uk: 'Звірте вхід і години роботи на місці. Час доставки може відрізнятися.',
  en: 'Check the entrance and opening hours. Delivery times may differ.',
};
export const leads: Lead[] = [
  {
    id: '822b211f-43ae-4c3b-84a8-b3814a027691',
    draft: {
      name: uk('Корчма', 'Korchma'),
      kind: restaurant,
      address: uk('вул. Михайла Грушевського, 26'),
      categoryKeys: lunch,
      features: ['ukrainian'],
      point: { lat: 50.261114, lng: 28.665842 },
      website: 'https://pokrovskih.com.ua/korchma-ua/korchma-kontakti/',
    },
    note: {
      uk: 'На сайті два часи відкриття — 10:00 і 11:00. Уточніть графік.',
      en: 'The site shows both 10:00 and 11:00. Confirm the opening time.',
    },
  },
  {
    id: '3ea69368-7afe-472b-8c29-004e92656274',
    draft: {
      name: uk('Ресторан «Гермес»', 'Hermes Restaurant'),
      kind: restaurant,
      address: uk('майдан Визволення, 8а'),
      categoryKeys: lunch,
      point: { lat: 50.27513, lng: 28.6454233 },
      website: 'https://hermeshotel.com.ua/ua/pro-gotel',
    },
    note: {
      uk: 'Вказано координати готелю. Звірте вхід у ресторан і доступ для відвідувачів.',
      en: 'The pin marks the hotel. Confirm the restaurant entrance and access for visitors.',
    },
  },
  {
    id: '52a48c62-3e69-4bf6-bfd3-f43226d9ce92',
    draft: workshop('вул. Михайлівська, 10', true),
    map: 'https://maps.app.goo.gl/sZWUdPPRu8doenTZ7',
    note: {
      uk: 'Мережа вказує будинок 10, туристичний довідник — 9. Перевірте адресу й позначку.',
      en: 'The chain lists number 10, the tourism directory lists 9. Check the address and pin.',
    },
  },
  {
    id: '3f0ca996-de0e-4f8f-b60c-c11109b9ea53',
    draft: workshop('майдан Перемоги, 7', false),
    map: 'https://maps.app.goo.gl/ak8NBZrkhinEbVqC9',
    note: {
      uk: 'Звірте вхід за посиланням мережі. Це окрема філія.',
      en: 'Confirm the entrance using the chain’s link. This is a separate branch.',
    },
  },
  {
    id: '14354f94-cd62-4841-8279-b494afb94e05',
    draft: {
      name: uk('Fiche Pizza'),
      kind: uk('Піцерія', 'Pizzeria'),
      categoryKeys: lunch,
      address: uk('вул. Театральна, 3'),
      website: 'https://fichepizza.com.ua/zhytomyr/',
      menu: {
        kind: 'structured',
        photo: null,
        sections: [
          {
            title: uk('Закуски', 'Snacks'),
            items: [
              {
                name: uk('Фрі з сиром і курячим попкорном'),
                description: null,
                portion: uk('250 г', '250 g'),
                priceMinor: 14900,
                photo: null,
              },
            ],
          },
        ],
      },
    },
    note: {
      uk: 'Ціна однієї позиції з сайту доставки. Звірте її в закладі, уточніть можливість самовивозу та години роботи.',
      en: 'One online delivery price. Confirm in-store pricing, pickup and opening hours.',
    },
  },
  {
    id: 'eddbbb3b-6733-4658-b9be-4d8462c5aa3b',
    draft: canteen('майдан Перемоги, 3, ТЦ «Молодіжна мода»'),
    note: locationNote,
  },
  {
    id: '739d66d4-7d39-42b5-a9a5-705d36d835a0',
    draft: canteen('вул. Київська, 77, ТРЦ «Глобал UA», фудкорт'),
    note: locationNote,
  },
  {
    id: 'e89608cb-3344-4483-b66a-dc7030974bb0',
    draft: canteen('площа Житній ринок, 1, ТЦ «Житній», 4-й поверх'),
    note: locationNote,
  },
  {
    id: 'b91b385b-600c-4b72-abaa-185a79fba990',
    draft: canteen('просп. Миру, 15-А, ринок «Хмільники», 3-й поверх'),
    note: locationNote,
  },
];
