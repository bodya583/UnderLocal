// P05 may import only after checking mode AND the isolated database identity.
import { publishedFixtures, fixtureText, fixtureId, O } from '../dist/demo.js';
import { draft } from '../dist/private.js';

export function syntheticSeed(mode) {
  if (mode !== 'demo') throw Error('Synthetic records require demo mode');
  const rows = publishedFixtures().map(({ place: p, menu: m }) => {
    const data = draft.parse({
      name: p.name,
      address: p.address,
      point: p.point,
      categoryKeys: p.categoryKeys,
      averageBillMinor: p.averageBillMinor,
      hours: p.hours,
      temporaryClosed: p.temporaryClosed,
      menu: { kind: m.kind, sections: m.sections, photo: m.photo },
      sources: Object.entries(p.checks)
        .filter(([, v]) => v)
        .map(([key, checkedAt]) => ({
          scope: key.slice(0, -2),
          kind: 'synthetic',
          reference: 'private-test-evidence',
          checkedAt,
          mediaPermission: !!m.photo,
        })),
    });
    const pending = p.id === fixtureId(6);
    const working = structuredClone(data);
    if (pending) {
      working.name = fixtureText('Редакція F6');
      working.averageBillMinor = 10000;
      for (const s of working.sources)
        if (['profile', 'bill'].includes(s.scope)) s.checkedAt = null;
    }
    return {
      id: p.id,
      published: { id: p.revisionId, data },
      working: { id: pending ? fixtureId(406) : p.revisionId, data: working },
    };
  });
  rows.splice(4, 0, {
    id: fixtureId(5),
    published: null,
    working: {
      id: fixtureId(105),
      data: draft.parse({
        name: fixtureText('Тест F5'),
        address: fixtureText('Умовна точка F5'),
        point: { lat: 50.251, lng: O.lng },
        categoryKeys: ['coffee'],
        averageBillMinor: 5000,
        hours: rows[0].working.data.hours,
        menu: { kind: 'none', sections: [], photo: null },
        sources: ['profile', 'bill', 'hours'].map((scope) => ({
          scope,
          kind: 'synthetic',
          reference: 'private-F5-note',
          checkedAt: '2026-12-14T10:00:00Z',
          mediaPermission: false,
        })),
      }),
    },
  });
  return rows;
}
