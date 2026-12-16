import { venueFeatures } from './features.js';
// Server-only. Intentionally outside the package's public exports.
import { z } from 'zod';
import {
  detail,
  item,
  media,
  menuKind,
  nonempty,
  section,
  uuid,
  type Point,
} from './models.js';

const source = z.strictObject({
  scope: z.enum(['profile', 'bill', 'hours', 'menu']),
  kind: z.enum(['owner', 'permitted', 'field', 'synthetic']),
  reference: nonempty.max(500),
  checkedAt: z.iso.datetime().nullable(),
  mediaPermission: z.boolean(),
});
const draftMenu = z
  .strictObject({
    kind: menuKind,
    photo: media.nullable(),
    sections: z
      .array(
        section.extend({
          id: uuid.optional(),
          items: z
            .array(item.extend({ id: uuid.optional() }))
            .min(1)
            .max(300),
        }),
      )
      .max(30),
  })
  .refine(
    (m) =>
      (m.kind === 'photo') === !!m.photo &&
      (m.kind === 'structured') === m.sections.length > 0 &&
      m.sections.reduce((n, s) => n + s.items.length, 0) <= 300,
  );
export const draft = detail
  .pick({
    name: true,
    description: true,
    kind: true,
    photos: true,
    publicPhone: true,
    website: true,
    averageBillMinor: true,
    temporaryClosed: true,
    hours: true,
  })
  .partial()
  .extend({
    features: venueFeatures.optional(),
    name: detail.shape.name,
    address: detail.shape.address.nullable().optional(),
    point: detail.shape.point.nullable().optional(),
    categoryKeys: z
      .array(detail.shape.categoryKeys.element)
      .refine((a) => new Set(a).size === a.length)
      .optional(),
    menu: draftMenu.optional(),
    sources: z
      .array(source)
      .max(4)
      .refine((a) => new Set(a.map((s) => s.scope)).size === a.length)
      .optional(),
  });
export type Draft = z.infer<typeof draft>;
export const session = z.strictObject({
  user: z.strictObject({ id: uuid, role: z.literal('team') }).nullable(),
  csrfToken: nonempty,
});
export const login = z.strictObject({
  login: nonempty.max(140),
  password: z.string().min(1).max(1024),
});
export const create = z.strictObject({ draft });
export const transition = z.strictObject({
  expectedVersion: z.int().positive(),
});
export const replace = transition.extend({ draft });
export const editor = z.strictObject({
  id: uuid,
  version: z.int().positive(),
  visibility: z.enum(['draft', 'published', 'unpublished']),
  hasPendingChanges: z.boolean(),
  working: draft,
  publishedRevisionId: uuid.nullable(),
  updatedAt: z.iso.datetime(),
});
const samePoint = (a?: Point | null, b?: Point | null) =>
  a?.lat === b?.lat && a?.lng === b?.lng;
export function invalidateMovedProfile(previous: Draft, next: Draft) {
  const moved =
    !samePoint(previous.point, next.point) ||
    JSON.stringify(previous.address) !== JSON.stringify(next.address);
  if (!moved) return next;
  return {
    ...next,
    sources: next.sources?.map((s) =>
      s.scope === 'profile' ? { ...s, checkedAt: null } : s,
    ),
  };
}

export const applyClaim = z.strictObject({
  placeId: uuid,
  channel: z.enum(['phone', 'onsite']),
  consent: z.literal(true),
});
const reason = nonempty.max(280);
export const revoke = z.strictObject({ reason });
const reject = revoke.extend({ approve: z.literal(false) });
export const claimReview = z.union([
  reject,
  z.strictObject({
    approve: z.literal(true),
    outlet: z.literal(true),
    authority: z.literal(true),
    note: reason.optional(),
  }),
]);
export const proposalReview = z.union([
  reject,
  z.strictObject({ approve: z.literal(true), verified: z.literal(true) }),
]);
export const proposal = replace.refine((v) => !v.draft.sources?.length);

export const deleteGuest = z.strictObject({
  password: login.shape.password,
  confirm: z.literal(true),
});
export const savedChange = z.discriminatedUnion('kind', [
  transition.extend({ kind: z.literal('add'), id: uuid }),
  transition.extend({ kind: z.literal('remove'), id: uuid }),
  transition.extend({ kind: z.literal('clear') }),
  transition.extend({ kind: z.literal('undo') }),
  transition.extend({
    kind: z.literal('import'),
    ids: z.array(uuid).min(1).max(4),
    consent: z.literal(true),
  }),
]);
