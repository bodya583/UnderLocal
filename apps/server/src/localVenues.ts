import type { PoolClient } from 'pg';
import { localVenues } from '@underlocal/contracts/fynway';
import { saveRevision } from './revision.ts';
const text = (original: string, translation: string | null = null) => ({
  original,
  lang: 'uk' as const,
  translation,
});
// Only add missing listings. A new import must not replace a venue owner's edits.
export async function addCityListings(db: PoolClient) {
  let count = 0;
  for (const v of localVenues) {
    const revision = '5' + v.id.slice(1);
    const inserted = await db.query(
      'INSERT INTO place(id,working,published,published_at,ever) VALUES($1,$2,$2,now(),true) ON CONFLICT(id) DO NOTHING',
      [v.id, revision],
    );
    if (!inserted.rowCount) continue;
    await saveRevision(db, v.id, revision, {
      name: text(v.name),
      address: text(v.address),
      website: v.url,
      point: v.point,
      kind: text(
        v.name === 'Час Поїсти' ? 'Кафе' : 'Заклад харчування',
        v.name === 'Час Поїсти' ? 'Café' : 'Food & drink',
      ),
      description: text(
        'Перед візитом перевірте години роботи й ціни на сайті закладу.',
        'Check opening times and prices on the venue website before visiting.',
      ),
      categoryKeys: ['lunch'],
      averageBillMinor: null,
      menu: v.items.length
        ? {
            kind: 'structured',
            photo: null,
            sections: [
              {
                title: text('Вибрані страви', 'Selected items'),
                items: v.items.map(([label, price]) => {
                  const [name, portion] = label.split(' · ');
                  return {
                    name: text(name),
                    portion: portion ? text(portion) : null,
                    priceMinor: price * 100,
                    description: null,
                    photo: null,
                  };
                }),
              },
            ],
          }
        : undefined,
    });
    count++;
  }
  if (count) await db.query('UPDATE catalogue SET version=version+1');
  return count;
}
