import type { Request, Router } from 'express';
import type { PoolClient } from 'pg';
import { ownerReply } from '@underlocal/contracts/reviews';
import { processPhoto } from './photoProcessing.ts';
import { atomic, Fault, mode } from './db.ts';
import { sprintHost, mobileProfiles } from './sprint.ts';
import {
  reviewThreshold,
  reviewPageSize,
  reviewPage,
  reviewPlace,
  publicReviews,
  myReview,
  reviewQueue,
  moderationAction,
  reviewAction,
  type Decision,
  type ReviewAction,
} from '@underlocal/contracts/reviews';

export const reviewsEnabled =
  mode === 'demo' &&
  (!sprintHost || mobileProfiles) &&
  process.env.FYNWAY_GUEST_ACCOUNTS !== '0' &&
  process.env.FYNWAY_REVIEWS === '1';

export const publicReply = `CASE WHEN EXISTS(SELECT 1 FROM membership gr JOIN owner_user ow ON ow.id=gr.applicant AND ow.active WHERE gr.id=r.replied_by AND gr.place_id=r.place_id AND gr.revoked IS NULL) THEN r.reply END AS reply`;
const projection = `r.id,r.revision,r.score,r.body AS text,r.lang,r.updated,r.photo,${publicReply}`;
const privateFields = `${projection},r.state,r.reason,
 (r.state IN ('rejected','hidden') AND r.appeal IS NULL) AS "canAppeal"`;
function page(req: Request) {
  const query = reviewPage.safeParse(req.query);
  if (!query.success) throw new Fault(400, 'BAD_REQUEST');
  return (query.data.page - 1) * reviewPageSize;
}
function place(req: Request) {
  const id = reviewPlace.safeParse(req.params.place);
  if (!id.success) throw new Fault(404, 'NOT_FOUND');
  return id.data.toLowerCase();
}
const iso = <T extends { updated: Date }>(row: T) => ({
  ...row,
  updated: row.updated.toISOString(),
});

// One query per result page. Apply the same publication rules as the review feed.
export async function attachRatings(
  db: PoolClient,
  places: { id: string; rating?: { count: number; average: number | null } }[],
) {
  if (!reviewsEnabled || !places.length) return;
  const { rows } = await db.query<{
    id: string;
    count: number;
    average: number | null;
  }>(
    `SELECT r.place_id AS id,count(*)::int AS count,CASE WHEN count(*) >= $2 THEN round(avg(r.score),1)::float END AS average FROM place_review r JOIN guest_user u ON u.id=r.author AND u.active WHERE r.state='published' AND r.place_id=ANY($1::uuid[]) GROUP BY r.place_id`,
    [places.map((p) => p.id), reviewThreshold],
  );
  const byPlace = new Map(rows.map(({ id, ...scores }) => [id, scores]));
  for (const p of places)
    p.rating = byPlace.get(p.id) ?? { count: 0, average: null };
}

export function mountReviewFeed(router: Router) {
  router.get('/places/:place/reviews', async (req, res) => {
    const id = place(req),
      offset = page(req);
    const feed = await atomic(async (db) => {
      const eligible = ` FROM place_review r JOIN guest_user u ON u.id=r.author AND u.active
     WHERE r.place_id=$1 AND r.state='published'`;
      if (
        !(await db.query('SELECT 1 FROM public_place WHERE id=$1', [id]))
          .rowCount
      )
        throw new Fault(404, 'NOT_FOUND');
      const {
        rows: [stats],
      } = await db.query(
        `SELECT count(*)::int AS count, ARRAY[
        count(*) FILTER(WHERE r.score=1),count(*) FILTER(WHERE r.score=2),count(*) FILTER(WHERE r.score=3),count(*) FILTER(WHERE r.score=4),count(*) FILTER(WHERE r.score=5)]::int[] AS distribution,
    CASE WHEN count(*)>=$2 THEN round(avg(r.score),1)::float END AS average${eligible}`,
        [id, reviewThreshold],
      );
      const rows = await db.query(
        `SELECT ${projection}${eligible} ORDER BY r.updated DESC,r.id LIMIT $2 OFFSET $3`,
        [id, reviewPageSize, offset],
      );
      return publicReviews.parse({
        data: { ...stats, items: rows.rows.map(iso) },
      });
    }, true);
    res.json(feed);
  });
}

async function event(
  db: PoolClient,
  actor: string,
  row: { id: string; revision: number; place_id: string },
  command: Decision | ReviewAction,
  team = false,
) {
  await db.query(
    `INSERT INTO review_event(review_id,place_id,revision,action,reason,member,moderator)
   VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [
      row.id,
      row.place_id,
      row.revision,
      command.action,
      'reason' in command ? command.reason : null,
      team ? null : actor,
      team ? actor : null,
    ],
  );
}
async function closeReports(db: PoolClient, id: string) {
  await db.query(
    'UPDATE review_report SET closed=now() WHERE review_id=$1 AND closed IS NULL',
    [id],
  );
}
function conflict(): never {
  throw new Fault(409, 'CONFLICT');
}

async function writeReview(
  db: PoolClient,
  actor: string,
  id: string,
  c: ReviewAction,
) {
  // Serialize per-account quotas across all devices. An author can always withdraw.
  if (
    !(
      await db.query(
        'SELECT 1 FROM guest_user WHERE id=$1 AND active FOR UPDATE',
        [actor],
      )
    ).rowCount
  )
    throw new Fault(401, 'SESSION_EXPIRED');
  if (c.action !== 'remove') {
    if (
      !(
        await db.query(
          'SELECT 1 FROM place WHERE id=$1 AND published IS NOT NULL FOR SHARE',
          [id],
        )
      ).rowCount
    )
      throw new Fault(404, 'NOT_FOUND');
    const quota = await db.query(
      `SELECT 1 FROM review_event WHERE member=$1 AND action<>'remove'
     AND created>now()-interval '1 hour' OFFSET 11 LIMIT 1`,
      [actor],
    );
    if (quota.rowCount) throw new Fault(429, 'RATE_LIMITED');
  }
  const photo =
    (c.action === 'edit' || c.action === 'submit') && c.photo
      ? 'data:image/webp;base64,' +
        (
          await processPhoto(
            Buffer.from(c.photo.split(',')[1], 'base64'),
            'image/jpeg',
          )
        ).preview.toString('base64')
      : null;
  if (c.action === 'submit') {
    const created = await db.query(
      `INSERT INTO place_review(place_id,author,score,body,lang,photo) VALUES($1,$2,$3,$4,$5,$6)
     ON CONFLICT(author,place_id) DO NOTHING RETURNING id,place_id,revision`,
      [id, actor, c.score, c.text, c.lang, photo],
    );
    if (!created.rowCount) conflict();
    return event(db, actor, created.rows[0], c);
  }
  const {
    rows: [row],
  } = await db.query(
    `SELECT * FROM place_review WHERE id=$1 AND place_id=$2 AND
   (CASE WHEN $3 THEN state='published' ELSE author=$4 END) FOR UPDATE`,
    [c.id, id, c.action === 'report', actor],
  );
  if (!row || row.revision !== c.revision) conflict();
  if (c.action === 'report') {
    if (row.author === actor) throw new Fault(403, 'FORBIDDEN');
    const flag = await db.query(
      `INSERT INTO review_report(review_id,edition,reporter,reason)
     VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
      [row.id, row.edition, actor, c.reason],
    );
    if (!flag.rowCount) throw new Fault(409, 'ALREADY_REPORTED');
    return event(db, actor, row, c);
  }
  if (c.action === 'remove') {
    await db.query('DELETE FROM place_review WHERE id=$1', [row.id]);
  } else if (c.action === 'edit') {
    await closeReports(db, row.id);
    await db.query(
      `UPDATE place_review SET score=$2,body=$3,lang=$4,photo=CASE WHEN $5 THEN $6 ELSE photo END,reply=NULL,replied_by=NULL,state='pending',edition=edition+1,
    reason=NULL,appeal=NULL,moderator=NULL,revision=revision+1,updated=now() WHERE id=$1`,
      [row.id, c.score, c.text, c.lang, c.photo !== undefined, photo],
    );
  } else {
    if (!['hidden', 'rejected'].includes(row.state) || row.appeal !== null)
      conflict();
    await db.query(
      `UPDATE place_review SET state='appealed',appeal=$2,revision=revision+1,updated=now() WHERE id=$1`,
      [row.id, c.text],
    );
  }
  await event(db, actor, { ...row, revision: row.revision + 1 }, c);
}

// Team, guest and venue accounts have separate namespaces. Check both login
// collisions and other active sessions on this browser, including on appeal.
type OtherSessions = { guest: string | null; owner: string | null };
const moderation = `SELECT ${privateFields},r.place_id AS "placeId",r.appeal,
 p.profile->'name'->>'original' AS name,p.profile->'address'->>'original' AS address,
 ARRAY(SELECT f.reason FROM review_report f WHERE f.review_id=r.id AND closed IS NULL ORDER BY created) AS reports,
 (u.id=t.id OR u.login=t.login
 OR (r.state='appealed' AND r.moderator=t.id)
 OR EXISTS(SELECT 1 FROM guest_session s WHERE s.digest=$2 AND s.member=u.id AND s.idle>now() AND s.expires>now())
 OR EXISTS(SELECT 1 FROM membership m JOIN owner_user o ON o.id=m.applicant
    WHERE m.revoked IS NULL AND m.place_id=r.place_id AND (o.login=t.login OR o.id=t.id
     OR EXISTS(SELECT 1 FROM owner_session s WHERE s.digest=$3 AND s.member=o.id AND s.idle>now() AND s.expires>now())))
 ) AS blocked
 FROM place_review r JOIN public_place p ON p.id=r.place_id JOIN guest_user u ON u.id=r.author AND u.active
 JOIN team_user t ON t.id=$1 AND t.active
 WHERE (r.state IN ('pending','appealed') OR (r.state='published' AND EXISTS
  (SELECT 1 FROM review_report f WHERE f.review_id=r.id AND f.closed IS NULL)))`;

async function moderate(
  db: PoolClient,
  actor: string,
  other: OtherSessions,
  req: Request,
) {
  const params = [actor, other.guest, other.owner];
  if (req.method === 'GET') {
    const { rows } = await db.query(
      `${moderation} ORDER BY r.updated,r.id LIMIT $4 OFFSET $5`,
      [...params, reviewPageSize + 1, page(req)],
    );
    return reviewQueue.parse({
      more: rows.length > reviewPageSize,
      items: rows.slice(0, reviewPageSize).map(iso),
    });
  }
  const parsed = moderationAction.safeParse(req.body);
  if (!parsed.success) throw new Fault(422, 'VALIDATION');
  const c = parsed.data;
  // Lock before reading flags so a report arriving during a decision isn't silently closed.
  if (
    !(
      await db.query(
        'SELECT 1 FROM place_review WHERE id=$1 AND revision=$2 FOR UPDATE',
        [c.id, c.revision],
      )
    ).rowCount
  )
    conflict();
  const {
    rows: [r],
  } = await db.query(`${moderation} AND r.id=$4`, [...params, c.id]);
  if (!r) conflict();
  if (r.blocked) throw new Fault(403, 'FORBIDDEN');
  if (
    r.reports.length !== c.reports ||
    (r.state === 'published') !==
      (c.action === 'hide' || c.action === 'dismiss')
  )
    conflict();
  if (
    !(
      await db.query(
        'SELECT 1 FROM place WHERE id=$1 AND published IS NOT NULL FOR SHARE',
        [r.placeId],
      )
    ).rowCount
  )
    conflict();
  const state = {
    approve: 'published',
    reject: 'rejected',
    hide: 'hidden',
    dismiss: 'published',
  }[c.action];
  const {
    rows: [changed],
  } = await db.query(
    `UPDATE place_review SET state=$2,reason=$3,moderator=$4,
    appeal=CASE WHEN $2='published' THEN NULL ELSE appeal END,
    revision=revision+1,updated=CASE WHEN $5 THEN updated ELSE now() END
    WHERE id=$1 RETURNING id,place_id,revision`,
    [
      c.id,
      state,
      'reason' in c ? c.reason : null,
      actor,
      c.action === 'dismiss',
    ],
  );
  await closeReports(db, c.id);
  await event(db, actor, changed, c, true);
  return { ok: true };
}

export async function reviews(
  db: PoolClient,
  actor: string,
  req: Request,
  other?: OtherSessions,
) {
  if (!['GET', 'POST'].includes(req.method)) throw new Fault(404, 'NOT_FOUND');
  if (other) return moderate(db, actor, other, req);
  const id = place(req);
  if (req.method === 'POST') {
    const parsed = reviewAction.safeParse(req.body);
    if (!parsed.success) throw new Fault(422, 'VALIDATION');
    await writeReview(db, actor, id, parsed.data);
  }
  const {
    rows: [item],
  } = await db.query(
    `SELECT ${privateFields} FROM place_review r WHERE r.author=$1 AND r.place_id=$2`,
    [actor, id],
  );
  return myReview.parse({ member: actor, review: item ? iso(item) : null });
}

export async function answerReview(
  db: PoolClient,
  actor: string,
  body: unknown,
) {
  const result = ownerReply.safeParse(body);
  if (!result.success) throw new Fault(422, 'VALIDATION');
  const { id, reply, revision } = result.data;
  const { rowCount } = await db.query(
    `UPDATE place_review r SET reply=$3,replied_by=CASE WHEN $3::text IS NULL THEN NULL ELSE m.id END,revision=r.revision+1
 FROM membership m JOIN public_place p ON p.id=m.place_id
 WHERE r.id=$1 AND r.revision=$2 AND r.place_id=m.place_id AND m.applicant=$4 AND m.revoked IS NULL AND r.state='published'`,
    [id, revision, reply, actor],
  );
  if (!rowCount) conflict();
  return { ok: true };
}
