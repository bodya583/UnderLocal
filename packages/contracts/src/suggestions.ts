import { z } from 'zod';
import { minor, uuid } from './models.js';

// Short public facts only. Do not accept markup, links or personal contacts.
const forbidden =
  /[<>@\p{Cc}\p{Cf}]|(?:https?|javascript|file|vbscript|data|mailto|tel)\s*:|(?:\/\/|www\.)|[\p{L}\d-]+\.[\p{L}]{2,}\b|(?:\d[\s().+-]*){9}/iu;
const plain = (length: number) =>
  z
    .string()
    .trim()
    .min(2)
    .max(length)
    .refine((v) => !forbidden.test(v));
const note = z
  .string()
  .max(500)
  .transform((s) => s.replace(/\r?\n/g, ' '))
  .pipe(plain(500));
export const correctionFields = [
  'hours',
  'address',
  'relocation',
  'closed',
  'duplicate',
  'menu',
  'other',
] as const;
const target = {
  kind: z.literal('correction'),
  placeId: uuid,
  revisionId: uuid,
};
export const suggestion = z.union([
  z.strictObject({
    kind: z.literal('new'),
    field: z.enum(['place', 'branch']),
    name: plain(140),
    address: plain(240),
    lang: z.enum(['uk', 'en']),
    note: note.optional(),
  }),
  z.strictObject({ ...target, field: z.enum(correctionFields), note }),
  z
    .strictObject({
      ...target,
      field: z.literal('price'),
      itemId: uuid,
      priceMinor: minor.positive().nullable(),
      note: note.optional(),
    })
    .refine((v) => v.priceMinor !== null || !!v.note),
]);
export type Suggestion = z.infer<typeof suggestion>;
const version = z.int().positive();
export const decision = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('reject'),
    expectedVersion: version,
    reason: z.enum(['unrelated', 'unverifiable', 'obsolete', 'duplicate']),
  }),
  z.strictObject({
    action: z.literal('merge'),
    expectedVersion: version,
    targetId: uuid,
    targetVersion: version,
  }),
  z.strictObject({
    action: z.literal('draft'),
    expectedVersion: version,
    targetVersion: version.optional(),
  }),
]);
export type Decision = z.infer<typeof decision>;
export type Candidate = {
  id: string;
  name: string;
  address: string | null;
  version: number;
  published: boolean;
};
export type Ticket = {
  id: string;
  version: number;
  createdAt: string;
  body: Suggestion;
  status: 'pending' | Decision['action'];
  resultId: string | null;
  reason: Extract<Decision, { action: 'reject' }>['reason'] | null;
  placeName: string | null;
  address: string | null;
  itemName: string | null;
  price: number | null;
  currentRevision: string | null;
  placeVersion: number | null;
  hasDraft: boolean;
  currentItem: string | null;
  currentPrice: number | null;
};
