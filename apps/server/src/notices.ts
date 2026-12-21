import { createHash, randomBytes } from 'node:crypto';
import { parseCookie } from 'cookie';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  canNotify,
  noticeLifetime,
  noticeTopic,
  noticeCommand,
  noticeFeed,
  noticeReply,
  type NoticeCommand,
  type NoticeTopic,
} from '@underlocal/contracts/notices';
import { atomic, Fault, mode } from './db.ts';
import { offlineEnabled } from './pwa.ts';
import type { PoolClient } from 'pg';

const site = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:4173');
const local =
  mode === 'demo' &&
  !process.env.FYNWAY_SPRINT_HOST &&
  site.hostname === '127.0.0.1' &&
  process.env.PGHOST === '127.0.0.1' &&
  process.env.PGDATABASE?.startsWith('fynway_demo');
export const noticesEnabled = !!(
  local &&
  offlineEnabled &&
  process.env.FYNWAY_NOTIFICATIONS === '1'
);
const cookie = 'fynway-notices';
const path = '/api/notifications';
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

type Device = {
  digest: string;
  topic: NoticeTopic | null;
  lang: 'uk' | 'en' | null;
  started: Date;
  expires: Date;
  last_attempt: Date | null;
  retired: Date | null;
  reason: string | null;
};
const inactive = (status: 'expired' | 'revoked' | 'off') =>
  noticeReply.parse({ state: { status }, delivery: null });

// Feed and notification claims always re-read the current published revision.
// No draft, previous revision, user input or sponsored slot is a target.
async function recent(db: PoolClient, topic: NoticeTopic, since: Date | null) {
  const { rows } = await db.query(
    `SELECT p.id,p.profile->'name' AS name,p.published_at AS published
 FROM public_place p JOIN evidence e ON e.revision_id=p.revision_id AND e.scope='profile' AND e.kind='synthetic'
 WHERE ($1::text='catalogue' OR 'coffee'=ANY(p.keys))
 AND ($2::timestamptz IS NULL OR p.published_at>$2)
 AND p.published_at<=clock_timestamp()
 ORDER BY p.published_at DESC,p.id LIMIT 5`,
    [topic, since],
  );
  return noticeFeed.parse(
    rows.map((r) => ({ ...r, published: r.published.toISOString() })),
  );
}

async function apply(db: PoolClient, digest: string, cmd: NoticeCommand) {
  // Lock even the absent row so that two actions on one browser cannot race.
  await db.query(
    "SELECT pg_advisory_xact_lock(hashtext('notice'),hashtext($1))",
    [digest],
  );
  let row: Device | undefined = (
    await db.query<Device>(
      'SELECT * FROM notice_device WHERE digest=$1 FOR UPDATE',
      [digest],
    )
  ).rows[0];
  const now: Date = (await db.query('SELECT clock_timestamp() AS now')).rows[0]
    .now;
  const at = now.getTime();
  if (row && !row.retired && (cmd.action === 'revoke' || row.expires <= now)) {
    const reason = cmd.action === 'revoke' ? cmd.reason : 'expired';
    await db.query(
      'UPDATE notice_device SET topic=NULL,lang=NULL,retired=least(expires,$2),reason=$3 WHERE digest=$1',
      [digest, now, reason],
    );
    if (cmd.action !== 'subscribe')
      return inactive(reason === 'expired' ? 'expired' : 'revoked');
    row.retired = now;
  }
  if (cmd.action === 'subscribe' && (!row || row.retired)) {
    row = (
      await db.query<Device>(
        `INSERT INTO notice_device(digest,topic,lang,started,expires)
     VALUES($1,$2,$3,$4,$5) ON CONFLICT(digest) DO UPDATE SET topic=excluded.topic,
     lang=excluded.lang,started=excluded.started,expires=excluded.expires,retired=NULL,reason=NULL RETURNING *`,
        [digest, cmd.topic, cmd.lang, now, new Date(at + noticeLifetime)],
      )
    ).rows[0];
  }
  if (!row) return inactive('off');
  if (row.retired)
    return inactive(row.reason === 'expired' ? 'expired' : 'revoked');
  if (cmd.action === 'preferences' || cmd.action === 'check') {
    const topic = cmd.action === 'preferences' ? cmd.topic : row.topic;
    if (row.topic !== topic || row.lang !== cmd.lang)
      row = (
        await db.query<Device>(
          `UPDATE notice_device SET started=CASE WHEN topic<>$2 THEN $4 ELSE started END,
       topic=$2,lang=$3 WHERE digest=$1 RETURNING *`,
          [digest, topic, cmd.lang, now],
        )
      ).rows[0];
  }
  const state = {
    status: 'active',
    lang: row.lang,
    topic: row.topic,
    expires: row.expires.toISOString(),
  };
  let delivery = null;
  if (
    cmd.action === 'check' &&
    canNotify(at, row.last_attempt?.getTime() ?? null, row.expires.getTime())
  ) {
    const since = new Date(
      Math.max(
        row.started.getTime(),
        row.last_attempt?.getTime() ?? 0,
        at - 86400000,
      ),
    );
    const [place] = await recent(db, row.topic!, since);
    if (place) {
      // Reserve one display attempt, including when the response is lost.
      await db.query(
        'UPDATE notice_device SET last_attempt=$2 WHERE digest=$1',
        [digest, now],
      );
      delivery = {
        id: place.id,
        lang: row.lang,
        expires: new Date(
          Math.min(at + 30000, row.expires.getTime()),
        ).toISOString(),
      };
    }
  }
  return noticeReply.parse({ state, delivery });
}

export const notices = Router();
notices.use(
  rateLimit({
    windowMs: 60000,
    limit: 45,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
  }),
);
notices.get('/feed', async (req, res) => {
  const topic = noticeTopic.safeParse(req.query.topic);
  if (!topic.success || Object.keys(req.query).length !== 1)
    throw new Fault(422, 'VALIDATION');
  res.json({ data: await atomic((db) => recent(db, topic.data, null), true) });
});
notices.post('/device', async (req, res) => {
  if (req.get('Origin') !== site.origin || req.get('X-Fynway-Device') !== 'v1')
    throw new Fault(403, 'CSRF_REJECTED');
  if (!req.is('application/json')) throw new Fault(415, 'UNSUPPORTED_MEDIA');
  const parsed = noticeCommand.safeParse(req.body);
  if (!parsed.success || Object.keys(req.query).length)
    throw new Fault(422, 'VALIDATION');
  const cmd = parsed.data;
  const prev = parseCookie(req.headers.cookie ?? '')[cookie];
  const token = prev && /^[a-z0-9_-]{43}$/i.test(prev) ? prev : null;
  if (!token && cmd.action !== 'subscribe') {
    res.json({ data: inactive('off') });
    return;
  }
  const device = token ?? randomBytes(32).toString('base64url');
  const data = await atomic((db) => apply(db, hash(device), cmd));
  if (cmd.action === 'subscribe')
    res.cookie(cookie, device, {
      httpOnly: true,
      secure: site.protocol === 'https:',
      path,
      sameSite: 'strict',
      maxAge: noticeLifetime + 86400000,
    });
  res.json({ data });
});

// Decommissioning the pilot must not indefinitely retain expired rows.
export function startNoticeCleanup() {
  if (!local) return;
  async function sweep() {
    try {
      await atomic(async (db) => {
        if (
          !(await db.query("SELECT to_regclass('notice_device') AS name"))
            .rows[0].name
        )
          return;
        await db.query(
          "UPDATE notice_device SET retired=expires,reason='expired',topic=NULL,lang=NULL WHERE retired IS NULL AND expires<=now()",
        );
        await db.query(
          "DELETE FROM notice_device WHERE retired<=now()-interval '24 hours'",
        );
      });
    } catch {
      if (noticesEnabled) console.error('Notification cleanup unavailable');
    }
  }
  void sweep();
  setInterval(sweep, 3600000).unref();
}
