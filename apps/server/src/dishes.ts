import {
  currentDeclaration,
  item,
  type PublicItem,
  type Declaration,
} from '@underlocal/contracts/fynway';
import type { Verification } from '@underlocal/contracts/editor';
import { mode } from './db.ts';

export const dishesEnabled =
  mode === 'demo' && process.env.FYNWAY_DISH_SEARCH === '1';
type Stored = Omit<PublicItem, 'declaration'> & { verification?: Verification };
// Explicit fictional test cases for the immutable showcase revisions only.
// Do not infer any composition from the name, translation, or venue tags.
type Example = Pick<Declaration, 'substances' | 'vegan' | 'crossContact'>;
const examples: Record<string, Example> = {
  '2:0': {
    substances: { milk: 'present', meat: 'absent' },
    vegan: 'no',
    crossContact: 'possible',
  },
  '2:1': {
    substances: { lactose: 'absent', milk: 'absent', meat: 'absent' },
    vegan: 'yes',
    crossContact: 'unknown',
  },
  '3:0': { substances: {}, vegan: 'no', crossContact: 'possible' },
  '3:1': {
    substances: {
      meat: 'absent',
      lactose: 'absent',
      milk: 'absent',
      treeNuts: 'absent',
    },
    vegan: 'yes',
    crossContact: 'possible',
  },
  '3:2': {
    substances: { sugar: 'absent' },
    vegan: 'unknown',
    crossContact: 'unknown',
  },
  '13:0': {
    substances: { milk: 'absent', lactose: 'absent' },
    vegan: 'yes',
    crossContact: 'unknown',
  },
  '13:1': {
    substances: { milk: 'present', lactose: 'absent' },
    vegan: 'no',
    crossContact: 'possible',
  },
  '13:2': {
    substances: { treeNuts: 'present' },
    vegan: 'unknown',
    crossContact: 'possible',
  },
};
export function showcaseVerification(
  revision: string,
  position: number,
  checkedAt?: string,
): Verification | undefined {
  if (
    !dishesEnabled ||
    !checkedAt ||
    !/^30000000-0000-4000-8000-0000000000(0[1-9]|1[0-9]|2[0-5])$/.test(revision)
  )
    return;
  const key = Number(revision.slice(-2)) + ':' + position;
  return {
    reference: 'Fynway / synthetic / ' + key,
    translationReviewed: true,
    declaration: {
      checkedAt,
      expiresAt: new Date(Date.parse(checkedAt) + 30 * 86400000).toISOString(),
      ...(examples[key] ?? {
        substances: {},
        vegan: 'unknown',
        crossContact: 'unknown',
      }),
    },
  };
}
export function publicDish(
  stored: Stored,
  revision: string,
  position: number,
  checkedAt?: string,
): PublicItem {
  const { verification, ...plain } = stored;
  if (!dishesEnabled) return item.parse(plain);
  const review =
    verification ?? showcaseVerification(revision, position, checkedAt);
  const declaration = currentDeclaration(review?.declaration);
  return item.parse({
    ...plain,
    name: {
      ...plain.name,
      translation:
        declaration && review?.translationReviewed
          ? plain.name.translation
          : null,
    },
    ...(declaration ? { declaration } : {}),
  });
}
