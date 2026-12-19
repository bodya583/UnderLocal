import { z } from 'zod';
import { uuid, textOf } from './models.js';
import { kyivMinute } from './calendar.js';
export const noticeDay = 86400000;
export const noticeLifetime = 30 * noticeDay;
const lang = z.enum(['uk', 'en']);
export const noticeTopic = z.enum(['catalogue', 'coffee']);
export type NoticeTopic = z.infer<typeof noticeTopic>;
const prefs = { topic: noticeTopic, lang };
export const noticeCommand = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('subscribe'),
    consent: z.literal(true),
    ...prefs,
  }),
  z.strictObject({ action: z.literal('preferences'), ...prefs }),
  z.strictObject({ action: z.literal('status') }),
  z.strictObject({ action: z.literal('check'), lang }),
  z.strictObject({
    action: z.literal('revoke'),
    reason: z.enum(['user', 'permission', 'invalid']),
  }),
]);
export type NoticeCommand = z.infer<typeof noticeCommand>;
export const noticeState = z.discriminatedUnion('status', [
  z.strictObject({ status: z.enum(['off', 'revoked', 'expired']) }),
  z.strictObject({
    status: z.literal('active'),
    ...prefs,
    expires: z.iso.datetime(),
  }),
]);
export type NoticeState = z.infer<typeof noticeState>;
export const noticeReply = z.strictObject({
  state: noticeState,
  delivery: z
    .strictObject({ id: uuid, lang, expires: z.iso.datetime() })
    .nullable(),
});
export const noticeFeed = z
  .array(
    z.strictObject({
      id: uuid,
      name: textOf(140),
      published: z.iso.datetime(),
    }),
  )
  .max(5);
export const noticeFeedResponse = z.strictObject({ data: noticeFeed });
export type NoticeItem = z.infer<typeof noticeFeed>[number];
export function canNotify(now: number, last: number | null, expiry: number) {
  const kyiv = kyivMinute(now);
  if (!kyiv || now >= expiry || (last !== null && now - last < noticeDay))
    return false;
  const hour = Number(kyiv.slice(11, 13));
  return hour >= 9 && hour < 21;
}
