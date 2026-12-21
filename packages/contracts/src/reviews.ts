import { z } from 'zod';

export const reviewThreshold = 3;
export const reviewPageSize = 6;
export const reviewReason = z.enum(['spam', 'abuse', 'privacy', 'offTopic']);
export type ReviewReason = z.infer<typeof reviewReason>;
const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(5)
    .max(max)
    .refine(
      (value) =>
        !/[\x00-\x09\x0b-\x1f\x7f<>\u202a-\u202e\u2066-\u2069]|https?:|www\./i.test(
          value,
        ),
    );
const upload = z
  .string()
  .max(440000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/)
  .nullable()
  .optional();
export const ownerReply = z.strictObject({
  id: z.uuid(),
  revision: z.int().positive(),
  reply: plain(600).nullable(),
});
const content = {
  score: z.int().min(1).max(5),
  text: plain(1000),
  lang: z.enum(['uk', 'en']),
};
const target = { id: z.uuid(), revision: z.int().positive() };
export const reviewAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('submit'), photo: upload, ...content }),
  z.strictObject({
    action: z.literal('edit'),
    photo: upload,
    ...target,
    ...content,
  }),
  z.strictObject({ action: z.literal('remove'), ...target }),
  z.strictObject({ action: z.literal('appeal'), ...target, text: plain(400) }),
  z.strictObject({
    action: z.literal('report'),
    ...target,
    reason: reviewReason,
  }),
]);
export type ReviewAction = z.infer<typeof reviewAction>;
const decision = { ...target, reports: z.int().nonnegative() };
export const moderationAction = z.discriminatedUnion('action', [
  z.strictObject({ ...decision, action: z.literal('approve') }),
  z.strictObject({
    ...decision,
    action: z.literal('reject'),
    reason: reviewReason,
  }),
  z.strictObject({ ...decision, action: z.literal('dismiss') }),
  z.strictObject({
    ...decision,
    action: z.literal('hide'),
    reason: reviewReason,
  }),
]);
export type Decision = z.infer<typeof moderationAction>;
const summary = z.strictObject({
  ...target,
  ...content,
  updated: z.iso.datetime(),
  photo: z
    .string()
    .max(300000)
    .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/)
    .nullish(),
  reply: plain(600).nullish(),
});
export type Review = z.infer<typeof summary>;
const own = summary.extend({
  state: z.enum(['pending', 'published', 'rejected', 'hidden', 'appealed']),
  reason: reviewReason.nullable(),
  canAppeal: z.boolean(),
});
export const myReview = z.strictObject({
  member: z.uuid(),
  review: own.nullable(),
});
export type OwnReview = z.infer<typeof own>;
export const publicReviews = z.strictObject({
  data: z.strictObject({
    distribution: z.array(z.int().nonnegative()).length(5).optional(),
    count: z.int().nonnegative(),
    average: z.number().min(1).max(5).nullable(),
    items: z.array(summary).max(reviewPageSize),
  }),
});
export const reviewQueue = z.strictObject({
  more: z.boolean(),
  items: z
    .array(
      own.extend({
        name: z.string(),
        address: z.string(),
        placeId: z.uuid(),
        appeal: plain(400).nullable(),
        reports: z.array(reviewReason),
        blocked: z.boolean(),
      }),
    )
    .max(reviewPageSize),
});
export type ReviewQueue = z.infer<typeof reviewQueue>;
export const reviewPage = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,5}$/)
    .default('1')
    .transform(Number),
});
export const reviewPlace = z.uuid();
