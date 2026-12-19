import {
  specialDay,
  announcement,
  calendarIssue,
  noticeIssue,
} from './calendar.js';
import {
  amenityId,
  amenityFact,
  amenityScope,
  amenityKeys,
} from './amenities.js';
import { declaration } from './dishes.js';
import { venueFeatures } from './features.js';
// Server-only. Intentionally outside the package's public exports.
import { z } from 'zod';
import {
  detail,
  item,
  legacyMedia as media,
  orderDestination,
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
const verification = z.strictObject({
  reference: nonempty.max(300),
  translationReviewed: z.boolean(),
  declaration,
});
export type Verification = z.infer<typeof verification>;
const draftMenu = z
  .strictObject({
    kind: menuKind,
    photo: media.nullable(),
    sections: z
      .array(
        section.extend({
          id: uuid.optional(),
          items: z
            .array(
              item.omit({ declaration: true }).extend({
                id: uuid.optional(),
                photo: media.nullable(),
                verification: verification.optional(),
              }),
            )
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
export const venueChecks = z
  .partialRecord(
    amenityId,
    amenityFact
      .extend({ reference: nonempty.max(300) })
      .refine(
        (v) =>
          !v.validUntil || Date.parse(v.checkedAt) < Date.parse(v.validUntil),
      ),
  )
  .refine((values) =>
    amenityKeys.every(
      (k) => !values[k] || values[k]?.scope === amenityScope[k],
    ),
  );
export type VenueChecks = z.infer<typeof venueChecks>;
export const permittedDestinations = z
  .array(orderDestination.extend({ placeId: uuid }))
  .max(5000);
export const orderLinks = z
  .array(
    orderDestination.extend({ reviewedUrl: z.string().max(512).nullable() }),
  )
  .max(2)
  .refine(
    (rows) => new Set(rows.map((row) => row.action)).size === rows.length,
  );
const evidence = {
  reference: nonempty.max(300),
  checkedAt: z.iso.datetime().nullable(),
};
export const calendarDraft = z
  .strictObject({
    overrides: z.array(specialDay.extend(evidence)).max(60),
    notices: z
      .array(announcement.extend({ ...evidence, cancelled: z.boolean() }))
      .max(40),
  })
  .superRefine((v, ctx) => {
    const issue = calendarIssue(v.overrides);
    if (issue)
      ctx.addIssue({ code: 'custom', path: ['overrides'], message: issue });
    v.notices.forEach((item, i) => {
      const message = noticeIssue(item);
      if (message)
        ctx.addIssue({ code: 'custom', path: ['notices', i], message });
    });
  });
export type CalendarDraft = z.infer<typeof calendarDraft>;
export const draft = detail
  .pick({
    name: true,
    description: true,
    kind: true,

    publicPhone: true,
    website: true,
    averageBillMinor: true,
    temporaryClosed: true,
    hours: true,
  })
  .partial()
  .extend({
    photos: z.array(media).max(8).optional(),
    orderLinks: orderLinks.optional(),
    calendar: calendarDraft.optional(),
    photoIds: z
      .array(uuid)
      .max(308)
      .refine((ids) => new Set(ids).size === ids.length)
      .optional(),
    features: venueFeatures.optional(),
    amenities: venueChecks.optional(),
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
import { cityId } from './cities.js';
export const create = z.strictObject({ draft });
export const cityCreate = create.extend({ cityId });
export const transition = z.strictObject({
  expectedVersion: z.int().positive(),
});
export const replace = transition.extend({ draft });
export const cityReplace = replace.extend({ cityId });
export const editor = z.strictObject({
  id: uuid,
  version: z.int().positive(),
  visibility: z.enum(['draft', 'published', 'unpublished']),
  hasPendingChanges: z.boolean(),
  working: draft,
  cityId: cityId.nullable().optional(),
  stationFood: z.literal(true).optional(),
  orderOptions: z.array(orderDestination).optional(),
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

const caption = nonempty
  .max(140)
  .refine(
    (s) =>
      /\p{L}{2,}[^\p{L}]+\p{L}{2,}/u.test(s) &&
      s.length >= 6 &&
      !/https?:|^www\.|\.(?:jpe?g|png|webp)$|^(?:фото|зображення|photo|picture|image)\s+(?:страви|закладу|dish|place|photo)$/iu.test(
        s,
      ),
  );
export const photoApproval = z
  .strictObject({
    rights: nonempty.min(6).max(300),
    confirmed: z.literal(true),
    alt: z.strictObject({
      original: caption,
      lang: z.enum(['uk', 'en']),
      translation: caption.nullable(),
    }),
    translationReviewed: z.boolean(),
  })
  .refine((v) => !v.alt.translation || v.translationReviewed);
export type PhotoEntry = {
  id: string;
  itemId: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  width: number;
  height: number;
  alt: z.infer<typeof photoApproval>['alt'] | null;
  rights: string | null;
};

// Only metadata for the signed-in team. No evidence fields are supplied by a lead.
export type IntakeRow = {
  id: string;
  name: string;
  address: string;
  website: string;
  map?: string;
  note: { uk: string; en: string };
  existingId: string | null;
  hasPoint: boolean;
};
