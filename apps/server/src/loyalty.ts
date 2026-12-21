import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { Request } from 'express';
import {
  loyaltyRules,
  pilotPlace,
  operatorAction,
  participantAction,
  operatorView,
  loyaltyView,
  reviewState,
  spendPoints,
  cardDays,
  type OperatorAction,
  type PlayerAction,
  type Rejection,
  type OperatorView,
} from '@underlocal/contracts/loyalty';
import { mode, Fault } from './db.ts';
import { sprintHost } from './sprint.ts';

export const loyaltyEnabled =
  mode === 'demo' &&
  !sprintHost &&
  process.env.FYNWAY_GUEST_ACCOUNTS !== '0' &&
  process.env.FYNWAY_LOYALTY === '1' &&
  process.env.PGHOST === '127.0.0.1' &&
  process.env.PGDATABASE?.startsWith('fynway_demo') &&
  new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173').hostname ===
    '127.0.0.1';

type Card = {
  id: string;
  code: string;
  joined: Date;
  expires: Date;
  closed: Date | null;
  join_key: string;
  rules: string;
};
type Action = Exclude<
  PlayerAction | OperatorAction,
  { action: 'join' | 'lookup' }
>;
type Audit = OperatorView['events'][number] & {
  grant_id: string | null;
  request_key: string;
};
const day = 86400000;
const missing = () => new Fault(404, 'NOT_FOUND');
function decide(
  cmd: Action,
  events: Audit[],
  state: NonNullable<OperatorView['card']>['state'],
  balance: number,
): { delta: number; rejection: Rejection | null } {
  const denied = (rejection: Rejection) => ({ delta: 0, rejection });
  const ok = (delta: number) => ({ delta, rejection: null });
  if (state === 'closed') return denied('closed');
  if (state === 'expired') return denied('expired');
  if (cmd.action === 'leave') return ok(0);
  if (state === 'paused') return denied('unavailable');
  if (cmd.action === 'issue') return ok(1);
  if (cmd.action === 'redeem')
    return balance >= spendPoints ? ok(-spendPoints) : denied('insufficient');
  const source = events.find((e) => e.id === cmd.target);
  if (
    !source ||
    source.rejection ||
    !['issue', 'redeem'].includes(source.action)
  )
    throw missing();
  const review = reviewState(events, source.id);
  if (cmd.action === 'dispute')
    return review === 'clear' ? ok(0) : denied('alreadyHandled');
  if (cmd.action === 'decline')
    return review === 'pending' ? ok(0) : denied('alreadyHandled');
  if (review === 'reversed') return denied('alreadyHandled');
  return balance >= source.delta ? ok(-source.delta) : denied('insufficient');
}

async function history(
  db: PoolClient,
  card: string,
  grant: string | null,
): Promise<Audit[]> {
  const { rows } = await db.query(
    `SELECT id,grant_id,request_key,action,delta,recorded,target,rejection
 FROM loyalty_event WHERE card_id=$1 ORDER BY seq`,
    [card],
  );
  return rows.map(({ recorded, ...r }) => ({
    ...r,
    at: recorded.toISOString(),
    mine: r.grant_id === null ? null : r.grant_id === grant,
  }));
}
async function pending(db: PoolClient, place: string) {
  const { rows } = await db.query(
    `SELECT DISTINCT c.code FROM loyalty_card c JOIN loyalty_event d ON d.card_id=c.id
 WHERE c.place_id=$1 AND c.closed IS NULL AND c.expires>clock_timestamp()
 AND d.action='dispute' AND d.rejection IS NULL AND NOT EXISTS (
 SELECT 1 FROM loyalty_event r WHERE r.card_id=c.id AND r.target=d.target
 AND r.action IN ('reverse','decline') AND r.rejection IS NULL) ORDER BY c.code`,
    [place],
  );
  return rows.map((r) => r.code);
}

export async function loyalty(
  db: PoolClient,
  req: Request,
  role: 'owner' | 'guest',
  actor: string,
) {
  const parsed = pilotPlace.safeParse(req.params.id);
  if (!parsed.success || Object.keys(req.query).length) throw missing();
  const place = parsed.data;
  const owner = role === 'owner';
  const command = owner
    ? operatorAction.safeParse(req.body)
    : participantAction.safeParse(req.body);
  if (req.method === 'POST' && !command.success)
    throw new Fault(422, 'VALIDATION');
  const cmd = req.method === 'POST' ? command.data : undefined;
  let grant: string | null = null;
  if (owner) {
    const row = (
      await db.query(
        `SELECT m.id FROM membership m JOIN owner_user o ON o.id=m.applicant AND o.active
    JOIN loyalty_operator a ON a.grant_id=m.id WHERE m.applicant=$1 AND m.place_id=$2 AND m.revoked IS NULL FOR SHARE OF m`,
        [actor, place],
      )
    ).rows[0];
    if (!row) throw new Fault(403, 'FORBIDDEN');
    grant = row.id;
  } else {
    // Serialize even the first join, before there is a card to lock.
    if (
      !(
        await db.query(
          `SELECT g.id FROM guest_user g JOIN loyalty_tester t ON t.guest_id=g.id
   WHERE g.id=$1 AND t.place_id=$2 AND g.active FOR UPDATE OF g`,
          [actor, place],
        )
      ).rowCount
    )
      throw new Fault(403, 'FORBIDDEN');
  }
  const published = !!(
    await db.query(
      'SELECT id FROM place WHERE id=$1 AND published IS NOT NULL FOR SHARE',
      [place],
    )
  ).rowCount;
  const ready =
    published &&
    !!(
      await db.query(
        `SELECT 1 FROM loyalty_operator a JOIN membership m ON a.grant_id=m.id
 JOIN owner_user o ON o.id=m.applicant AND o.active WHERE m.place_id=$1 AND m.revoked IS NULL`,
        [place],
      )
    ).rowCount;
  if (!ready && (owner || cmd?.action === 'join')) throw missing();
  const code = cmd && 'code' in cmd ? cmd.code : undefined;
  // Never allow a card code to select another guest's record or another outlet.
  let card: Card | undefined =
    owner && !code
      ? undefined
      : (
          await db.query<Card>(
            `SELECT * FROM loyalty_card WHERE place_id=$1 AND ${owner ? 'code=$2' : 'guest_id=$2'} FOR UPDATE`,
            [place, owner ? code : actor],
          )
        ).rows[0];
  const now: Date = (await db.query('SELECT clock_timestamp() AS now')).rows[0]
    .now;
  if (
    card &&
    Math.min(card.closed?.getTime() ?? Infinity, card.expires.getTime()) +
      cardDays * day <=
      now.getTime()
  )
    throw new Fault(410, 'RETENTION_ENDED');
  if (code && card?.code !== code) throw missing();
  let result: OperatorView['result'] = 'read',
    rejection: Rejection | null = null;
  if (cmd?.action === 'join') {
    if (card) {
      if (card.join_key !== cmd.key) throw new Fault(409, 'CARD_EXISTS');
      result = 'duplicate';
    } else {
      const serial = randomBytes(6).toString('hex').toUpperCase();
      card = (
        await db.query<Card>(
          `INSERT INTO loyalty_card(code,guest_id,place_id,join_key,rules,joined,expires)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            serial,
            actor,
            place,
            cmd.key,
            loyaltyRules,
            now,
            new Date(now.getTime() + cardDays * day),
          ],
        )
      ).rows[0];
      result = 'completed';
    }
  }
  if (!ready && !card) throw missing();
  let events = card ? await history(db, card.id, grant) : [];
  let balance = events.reduce((sum, e) => sum + e.delta, 0);
  const state = () =>
    card?.closed
      ? 'closed'
      : card && now >= card.expires
        ? 'expired'
        : !ready
          ? 'paused'
          : 'active';
  if (cmd && cmd.action !== 'join' && cmd.action !== 'lookup') {
    if (!card) throw missing();
    const prior = events.find((e) => e.request_key === cmd.key);
    const target = 'target' in cmd ? cmd.target : null;
    if (prior) {
      if (
        prior.grant_id !== grant ||
        prior.action !== cmd.action ||
        prior.target !== target
      )
        throw new Fault(409, 'KEY_REUSED');
      rejection = prior.rejection;
      result = rejection ? 'rejected' : 'duplicate';
    } else {
      if (
        target &&
        !events.some(
          (e) =>
            e.id === target &&
            !e.rejection &&
            (e.action === 'issue' || e.action === 'redeem'),
        )
      )
        throw missing();
      const decision = decide(cmd, events, state(), balance);
      rejection = decision.rejection;
      result = rejection ? 'rejected' : 'completed';
      await db.query(
        `INSERT INTO loyalty_event(card_id,seq,grant_id,request_key,action,target,delta,recorded,rejection)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          card.id,
          events.length + 1,
          grant,
          cmd.key,
          cmd.action,
          target,
          decision.delta,
          now,
          rejection,
        ],
      );
      if (!rejection && cmd.action === 'leave') {
        await db.query('UPDATE loyalty_card SET closed=$2 WHERE id=$1', [
          card.id,
          now,
        ]);
        card.closed = now;
      }
      balance += decision.delta;
      events = await history(db, card.id, grant);
    }
  }
  const status = state();
  const view = {
    place,
    now: now.toISOString(),
    result,
    rejection,
    card: card
      ? {
          code: card.code,
          joined: card.joined.toISOString(),
          expires: card.expires.toISOString(),
          rules: card.rules,
          state: status,
          balance: status === 'closed' || status === 'expired' ? 0 : balance,
        }
      : null,
  };
  // No private actor, guest ID, login, request key or rejected operator attempts in guest history.
  const records = events.map(({ grant_id, request_key, ...row }) => row);
  return owner
    ? operatorView.parse({
        ...view,
        events: records,
        pending: await pending(db, place),
      })
    : loyaltyView.parse({
        ...view,
        events: records
          .filter((e) => !e.rejection)
          .map(({ mine, ...row }) => row),
      });
}
