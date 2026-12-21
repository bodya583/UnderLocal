import { collections } from './collections.ts';
import { profile } from './preferences.ts';
import { startCode, checkCode } from './emailCodes.ts';
import { mailMode } from './mail/index.ts';
import { manageTrails, trailsEnabled } from './trails.ts';
import { loyaltyEnabled, loyalty } from './loyalty.ts';
import { simulationEnabled, simulate } from './subscription.ts';
import { promotionsEnabled, managePromotion } from './promotion.ts';
import { activityEnabled, ownerActivity } from './activity.ts';
import { waitEnabled, manageWait } from './wait.ts';
import { reviewsEnabled, reviews, answerReview } from './reviews.ts';
import { mediaEnabled, mountPhotoInbox } from './media.ts';
import { photoType } from './photoProcessing.ts';
import { sprintHost, sprintLogin, mobileProfiles } from './sprint.ts';
import express, { type Request, type Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { parseCookie } from 'cookie';
import { rateLimit } from 'express-rate-limit';
import { hash, verify, argon2id } from 'argon2';
import { login } from '@underlocal/contracts/editor';
import { normalize } from '@underlocal/contracts/fynway';
import type { PoolClient } from 'pg';
import { saved, deleteAccount } from './saved.ts';
import { ownership } from './ownership.ts';
import { mode, atomic, Fault } from './db.ts';
import { inbox } from './suggestions.ts';
import { edit } from './edit.ts';
import { intake } from './intake.ts';
const site = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173');
const secure = site.protocol === 'https:';
if (
  !secure &&
  !sprintHost &&
  !(site.protocol === 'http:' && site.hostname === '127.0.0.1')
)
  throw Error('HTTPS required');
const options = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
const baseName = sprintHost
  ? secure
    ? '__Host-fynway-sprint1'
    : 'fynway-sprint1'
  : secure
    ? '__Host-fynway'
    : 'fynway';
const fresh = () => randomBytes(32).toString('base64url');
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const dummy = hash(fresh(), { type: argon2id });
type Session = {
  member: string | null;
  csrf: string;
  digest: string;
  active: boolean;
};
// Table names and cookie scopes come only from the router instances.
function privateRouter(role: 'team' | 'owner' | 'guest') {
  const name = role === 'team' ? baseName : baseName + '-' + role;
  async function current(
    db: PoolClient,
    req: Request,
  ): Promise<Session | undefined> {
    const raw = parseCookie(req.headers.cookie ?? '')[name];
    if (!raw) return;
    const result = await db.query(
      `SELECT s.digest,s.csrf,s.member,u.active FROM ${role}_session s LEFT JOIN ${role}_user u ON u.id=s.member AND u.role='${role}' WHERE s.digest=$1 AND idle>now() AND expires>now() FOR UPDATE OF s`,
      [digest(raw)],
    );
    return result.rows[0];
  }
  function check(req: Request, s?: Session) {
    if (
      req.get('Origin') !== site.origin ||
      !s ||
      req.get('X-CSRF-Token') !== s.csrf
    )
      throw new Fault(403, 'CSRF_REJECTED');
    const upload =
      role === 'team' &&
      mediaEnabled &&
      req.method === 'POST' &&
      /^\/media\/[0-9a-f-]+\/upload$/i.test(req.path);
    if (
      upload ? !photoType(req.get('content-type')) : !req.is('application/json')
    )
      throw new Fault(415, 'UNSUPPORTED_MEDIA');
  }
  async function issue(db: PoolClient, member: string | null) {
    const token = fresh(),
      csrf = fresh();
    await db.query(
      `DELETE FROM ${role}_session WHERE idle<=now() OR expires<=now()`,
    );
    await db.query(
      `INSERT INTO ${role}_session(digest,csrf,member) VALUES($1,$2,$3)`,
      [digest(token), csrf, member],
    );
    return { token, member, csrf };
  }
  function send(
    res: Response,
    s: { member: string | null; csrf: string; token?: string },
  ) {
    if (s.token) res.cookie(name, s.token, options);
    res.json({
      data: {
        user: s.member ? { id: s.member, role } : null,
        csrfToken: s.csrf,
      },
    });
  }
  const team = express.Router();
  const throttle = (limit: number, windowMs = 60000, account = false) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
      ...(account
        ? {
            keyGenerator: (req: Request) =>
              digest(
                typeof req.body?.login === 'string'
                  ? normalize(req.body.login)
                  : '',
              ),
          }
        : {}),
    });
  team.use(throttle(180));
  // Anonymous catalogue visits do not create a private session.
  if (role === 'guest')
    team.get('/status', async (req, res) => {
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.member || !s.active) return null;
        return { ...(await saved(db, s.member)), csrf: s.csrf };
      });
      res.json({ data });
    });
  team.get('/session', async (req, res) => {
    send(
      res,
      await atomic(async (db) => {
        const s = await current(db, req);
        if (s && (!s.member || s.active)) return s;
        return issue(db, null);
      }),
    );
  });
  const small = express.json({ limit: '16kb' });
  if (role === 'guest' && mailMode) {
    team.post(
      ['/email/login', '/email/register', '/email/resend', '/email/verify'],
      small,
      throttle(30, 900000),
      async (req, res) => {
        const result = await atomic(async (db) => {
          const s = await current(db, req);
          check(req, s);
          if (!s || s.member) throw new Fault(409, 'SESSION_EXPIRED');
          const action = req.path.split('/')[2];
          if (action !== 'verify')
            return {
              data: await startCode(db, s.digest, action, req.body ?? {}),
            };
          const outcome = await checkCode(db, s.digest, req.body ?? {});
          if ('error' in outcome) return outcome;
          return issue(db, outcome.member);
        });
        if ('error' in result) throw new Fault(400, result.error!);
        if ('data' in result) {
          res.json(result);
          return;
        }
        send(res, result);
      },
    );
  }
  team.post(
    role !== 'team' ? ['/login', '/register'] : '/login',
    small,
    throttle(10, 900000),
    throttle(10, 900000, true),
    async (req, res) => {
      const result = await atomic(async (db) => {
        const s = await current(db, req);
        check(req, s);
        const parsed = login.safeParse(req.body);
        if (
          role === 'guest' &&
          ((mailMode && req.path === '/register') ||
            (parsed.success && normalize(parsed.data.login).includes('@')))
        )
          throw new Fault(401, 'INVALID_CREDENTIALS');
        if (
          !parsed.success ||
          (sprintHost &&
            (role !== 'guest' ||
              req.path !== '/login' ||
              normalize(parsed.data.login) !== sprintLogin))
        )
          throw new Fault(401, 'INVALID_CREDENTIALS');
        if (role !== 'team' && req.path === '/register') {
          const { login, password } = parsed.data;
          if (
            !/^[a-z0-9_-]{4,48}$/i.test(login) ||
            password.length < 15 ||
            password.length > 128
          )
            throw new Fault(422, 'VALIDATION');
          const inserted = await db.query(
            `INSERT INTO ${role}_user(login,hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id`,
            [normalize(login), await hash(password, { type: argon2id })],
          );
          if (!inserted.rowCount) throw new Fault(409, 'LOGIN_UNAVAILABLE');
          await db.query(`DELETE FROM ${role}_session WHERE digest=$1`, [
            s!.digest,
          ]);
          return issue(db, inserted.rows[0].id);
        }
        const {
          rows: [user],
        } = await db.query(
          `SELECT id,hash FROM ${role}_user WHERE login=$1 AND active AND role='${role}'`,
          [normalize(parsed.data.login)],
        );
        if (
          !(await verify(user?.hash ?? (await dummy), parsed.data.password)) ||
          !user
        )
          throw new Fault(401, 'INVALID_CREDENTIALS');
        await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [user.id]);
        if (
          !(
            await db.query(
              `SELECT 1 FROM ${role}_user WHERE id=$1 AND active AND hash=$2`,
              [user.id, user.hash],
            )
          ).rowCount
        )
          throw new Fault(401, 'INVALID_CREDENTIALS');
        await db.query(`DELETE FROM ${role}_session WHERE digest=$1`, [
          s!.digest,
        ]);
        return issue(db, user.id);
      });
      send(res, result);
    },
  );
  team.use(async (req, res, next) => {
    const s = await atomic(async (db) => {
      const s = await current(db, req);
      if (!s?.member) throw new Fault(401, 'AUTH_REQUIRED');
      if (!s.active) throw new Fault(403, 'FORBIDDEN');
      if (req.method !== 'GET' && req.method !== 'HEAD') check(req, s);
      // Background revocation checks must not keep an idle session alive.
      if (!(
        req.method === 'GET' &&
        ((role === 'owner' &&
          req.path === '/claims' &&
          req.query.poll === '1') ||
          (simulationEnabled &&
            role === 'team' &&
            req.path === '/subscription-simulator') ||
          (loyaltyEnabled && req.path.startsWith('/loyalty/')) ||
          (waitEnabled && req.path.startsWith('/waits/')))
      ))
        await db.query(
          `UPDATE ${role}_session SET idle=now()+interval '30 minutes' WHERE digest=$1`,
          [s.digest],
        );
      return s;
    });
    res.locals.actor = s.member;
    next();
  });
  team.post('/logout', small, async (req, res) => {
    if (!req.body || Object.keys(req.body).length)
      throw new Fault(400, 'BAD_REQUEST');
    await atomic(async (db) => {
      const s = await current(db, req);
      check(req, s);
      await db.query(`DELETE FROM ${role}_session WHERE digest=$1`, [
        s!.digest,
      ]);
    });
    res.clearCookie(name, options).json({ data: { signedOut: true } });
  });
  const writes = rateLimit({
    windowMs: 60000,
    limit: 60,
    keyGenerator: (_req, res) => res.locals.actor,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new Fault(429, 'RATE_LIMITED')),
  });
  team.use((req, res, next) =>
    req.method === 'GET' ? next() : writes(req, res, next),
  );
  if (
    role === 'guest' &&
    (!sprintHost || mobileProfiles) &&
    process.env.FYNWAY_PROFILE === '1'
  ) {
    team.all(
      ['/preferences', '/collections'],
      express.json({ limit: '96kb' }),
      async (req, res) => {
        if (!['GET', 'POST'].includes(req.method))
          throw new Fault(404, 'NOT_FOUND');
        const data = await atomic(async (db) => {
          const s = await current(db, req);
          if (!s?.active || !s.member || s.member !== res.locals.actor)
            throw new Fault(401, 'SESSION_EXPIRED');
          if (req.method === 'POST') check(req, s);
          if (req.path === '/collections')
            return collections(
              db,
              s.member,
              req.method === 'POST' ? (req.body ?? null) : undefined,
            );
          return profile(
            db,
            s.member,
            req.method === 'POST' ? (req.body ?? null) : undefined,
            req.query.details === '1',
          );
        });
        res.json({ data });
      },
    );
  }
  if (activityEnabled && role === 'owner') {
    team.get('/activity/:id', async (req, res) => {
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        return ownerActivity(db, s.member, req);
      });
      res.json({ data });
    });
  }
  if (trailsEnabled && role === 'team') {
    team.all('/trails', small, async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'POST')
        throw new Fault(404, 'NOT_FOUND');
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method === 'POST') check(req, s);
        return manageTrails(db, req, s.member);
      });
      res.json({ data });
    });
  }
  if (simulationEnabled && role === 'team') {
    team.all('/subscription-simulator', small, async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'POST')
        throw new Fault(404, 'NOT_FOUND');
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method === 'POST') check(req, s);
        return simulate(db, req, s.member);
      });
      res.json({ data });
    });
  }
  if (promotionsEnabled && role === 'team') {
    team.all('/promotions/:id', small, async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'POST')
        throw new Fault(404, 'NOT_FOUND');
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method === 'POST') check(req, s);
        return managePromotion(db, req, s.member);
      });
      res.json({ data });
    });
  }
  if (loyaltyEnabled && role !== 'team') {
    team.all('/loyalty/:id', throttle(45), small, async (req, res) => {
      if (req.method !== 'POST' && req.method !== 'GET')
        throw new Fault(404, 'NOT_FOUND');
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method === 'POST') check(req, s);
        // A read must belong to the same signed-in tab as the displayed card.
        if (req.method === 'GET' && req.get('X-CSRF-Token') !== s.csrf)
          throw new Fault(403, 'CSRF_REJECTED');
        return loyalty(db, req, role, s.member);
      });
      res.json({ data });
    });
  }
  if (waitEnabled && role !== 'guest') {
    team.all('/waits/:id', small, async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'POST')
        throw new Fault(404, 'NOT_FOUND');
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method === 'POST') check(req, s);
        return manageWait(db, req, role, s.member);
      });
      res.json({ data });
    });
  }
  if (reviewsEnabled && role === 'owner') {
    team.post('/reply', small, async (req, res) => {
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.active || !s.member || s.member !== res.locals.actor)
          throw new Fault(401, 'SESSION_EXPIRED');
        check(req, s);
        return answerReview(db, s.member, req.body);
      });
      res.json({ data });
    });
  }
  if (reviewsEnabled && role !== 'owner') {
    team.all(
      role === 'team' ? '/reviews' : '/reviews/:place',
      role === 'guest' ? express.json({ limit: '460kb' }) : small,
      async (req, res) => {
        const data = await atomic(async (db) => {
          const s = await current(db, req);
          if (!s?.active || !s.member || s.member !== res.locals.actor)
            throw new Fault(401, 'SESSION_EXPIRED');
          if (req.method !== 'GET') check(req, s);
          const cookies = parseCookie(req.headers.cookie ?? '');
          const other = (key: string) => {
            const raw = cookies[baseName + '-' + key];
            return raw ? digest(raw) : null;
          };
          return reviews(
            db,
            s.member,
            req,
            role === 'team'
              ? { guest: other('guest'), owner: other('owner') }
              : undefined,
          );
        });
        res.json({ data });
      },
    );
  }
  if (role === 'guest') {
    team.post('/delete', small, throttle(6, 900000), async (req, res) => {
      await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.member || s.member !== res.locals.actor || !s.active)
          throw new Fault(401, 'SESSION_EXPIRED');
        check(req, s);
        await deleteAccount(db, s.member, req.body);
      });
      res.clearCookie(name, options).json({ data: { deleted: true } });
    });
    team.all('/saved', small, async (req, res) => {
      if (!['GET', 'POST'].includes(req.method))
        throw new Fault(404, 'NOT_FOUND');
      const data = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.member || s.member !== res.locals.actor || !s.active)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method === 'POST') check(req, s);
        return {
          ...(await saved(
            db,
            s.member,
            req.method === 'GET' ? undefined : (req.body ?? null),
          )),
          csrf: s.csrf,
        };
      });
      res.json({ data });
    });
    team.use((_req, _res, next) => next(new Fault(404, 'NOT_FOUND')));
    return team;
  }
  if (role === 'team' && mediaEnabled)
    mountPhotoInbox(team, async (db, req, actor) => {
      const s = await current(db, req);
      if (!s?.active || !s.member || s.member !== actor)
        throw new Fault(401, 'SESSION_EXPIRED');
      check(req, s);
    });
  team.use(express.json({ limit: '512kb' }));
  team.all(
    [
      ...(role === 'team' && mode === 'live' ? ['/intake'] : []),
      '/places',
      '/places/:id',
      '/places/:id/:action',
      '/claims',
      '/claims/:id/:action',
      ...(role === 'team'
        ? ['/suggestions', '/suggestions/places', '/suggestions/:id/:action']
        : []),
      '/memberships/:id/:action',
      '/proposals/:id/:action',
    ],
    async (req, res) => {
      const result = await atomic(async (db) => {
        const s = await current(db, req);
        if (!s?.member || s.member !== res.locals.actor || !s.active)
          throw new Fault(401, 'SESSION_EXPIRED');
        if (req.method !== 'GET') check(req, s);
        if (role === 'team' && req.path.replace(/\/$/, '') === '/intake')
          return intake(db, req, s.member);
        if (role === 'team' && req.path.startsWith('/suggestions'))
          return inbox(db, req, s.member);
        if (role === 'team' && req.path.startsWith('/places'))
          return edit(db, req, s.member);
        if (mode !== 'demo') throw new Fault(404, 'NOT_FOUND');
        return ownership(db, req, s.member, role);
      });
      res.status(result.status).json(result.body);
    },
  );

  return team;
}
export const team = privateRouter('team');
export const owner = privateRouter('owner');
export const me = privateRouter('guest');
