export const countersEnabled =
  typeof document !== 'undefined' &&
  !!document.querySelector('meta[name="fynway-station-food"][content="local"]');
export const counterLabels = {
  uk: {
    kind: 'Їжа на АЗС',
    hint: 'Кафе й кавові точки зі своїм графіком',
    today: 'Кухня сьогодні',
    weekly: 'Графік кухні',
    station: 'АЗС',
    nonstop: 'Цілодобово',
    sample: 'Тестова точка',
    hours: 'Години кухні можуть відрізнятися від графіка АЗС.',
    closed: 'Кухня зачинена',
    opened: 'Кухня відчинена',
    temporary: 'Кухня тимчасово зачинена',
    hourShort: 'Графік кухні невідомий',
  },
  en: {
    kind: 'Petrol station food',
    hint: 'Cafés and coffee counters with their own hours',
    today: 'Food service today',
    weekly: 'Food service hours',
    station: 'Petrol station',
    nonstop: 'Open 24 hours',
    sample: 'Sample counter',
    hours: 'Food service hours may differ from station hours.',
    closed: 'Counter closed',
    opened: 'Counter open',
    temporary: 'Counter temporarily closed',
    hourShort: 'Counter hours unknown',
  },
};
