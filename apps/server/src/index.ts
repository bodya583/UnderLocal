import { createServer as httpServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import { sprintHost, sprintTls, mobileProfiles } from './sprint.ts';
import express, { type ErrorRequestHandler } from 'express';
import { noticesEnabled, notices, startNoticeCleanup } from './notices.ts';
import { setupMail } from './mail/setup.ts';
import { mountSite, headers } from './site.ts';
import { suggestions, suggestionsEnabled } from './suggestions.ts';
import { team, owner, me } from './team.ts';
import { activity, collecting, startActivityCleanup } from './activity.ts';
import { mountPromotion, promotionsEnabled } from './promotion.ts';
import { guest } from './public.ts';
import { Fault, pool } from './db.ts';
import { randomUUID } from 'node:crypto';
import type { Health } from '@underlocal/contracts';

const rawPort = process.env.PORT ?? '3000';
const port = Number(rawPort);
const mode = process.env.FYNWAY_MODE ?? 'demo';
if (!/^\d+$/.test(rawPort) || port < 1 || port > 65535)
  throw new Error('Invalid PORT');
if (mode !== 'demo' && mode !== 'live') throw new Error('Invalid FYNWAY_MODE');

const app = express();
app.disable('x-powered-by');
app.use(headers);
setupMail(app);
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
if (sprintHost) {
  app.use((req, _res, next) => {
    if (req.headers.host !== sprintHost + ':' + port)
      return next(new Fault(400, 'BAD_REQUEST'));
    next();
  });
  app.use('/api/me', (req, _res, next) => {
    if (
      !(mobileProfiles
        ? [
            '/status',
            '/session',
            '/logout',
            '/saved',
            '/preferences',
            '/collections',
            '/delete',
            '/email/login',
            '/email/register',
            '/email/resend',
            '/email/verify',
          ].includes(req.path) || /^\/reviews\/[a-f0-9-]{36}$/.test(req.path)
        : ['/status', '/session', '/login', '/logout', '/saved'].includes(
            req.path,
          ))
    )
      return next(new Fault(404, 'NOT_FOUND'));
    next();
  });
} else app.use('/api/team', team);
if (mode === 'demo' && process.env.FYNWAY_GUEST_ACCOUNTS !== '0')
  app.use('/api/me', me);
if (!sprintHost && mode === 'demo') app.use('/api/owner', owner);
app.use(express.json({ limit: '16kb' }));
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});
app.get('/api/health', (_req, res) => {
  res
    .set('Cache-Control', 'no-store')
    .json({ data: { status: 'ok', mode } } satisfies Health);
});
if (noticesEnabled) app.use('/api/notifications', notices);
startNoticeCleanup();
if (collecting) app.use('/api/activity', activity);
startActivityCleanup();
app.use('/api/suggestions', suggestions);
if (suggestionsEnabled) {
  const purge = () =>
    void pool
      .query(
        "DELETE FROM suggestion WHERE created_at<=now()-interval '30 days'",
      )
      .catch(() => console.error('Suggestion cleanup unavailable'));
  purge();
  setInterval(purge, 3600000).unref();
}
if (promotionsEnabled) mountPromotion(app);
app.use('/api', guest);
const failure = (code: string) => ({
  error: { code, requestId: randomUUID() },
});
app.use('/api', (_req, res) => {
  res.status(404).json(failure('NOT_FOUND'));
});
if (process.env.SERVE_CLIENT === '1') mountSite(app);
app.use((_req, res) => {
  res.status(404).json(failure('NOT_FOUND'));
});
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof Fault) {
    res.status(error.status).json({
      error: {
        code: error.code,
        requestId: randomUUID(),
        fields: error.fields,
      },
    });
    return;
  }
  const status = [400, 404, 413, 415].includes(error.status)
    ? Number(error.status)
    : 500;
  const codes: Record<number, string> = {
    400: 'BAD_REQUEST',
    404: 'NOT_FOUND',
    413: 'TOO_LARGE',
    415: 'UNSUPPORTED_MEDIA',
    500: 'INTERNAL',
  };
  res.status(status).json(failure(codes[status]));
};
app.use(errors);

const tls = sprintTls();
const server = tls ? httpsServer(tls, app) : httpServer(app);
const host =
  sprintHost ?? (process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1');
server.listen(port, host, () =>
  console.log((tls ? 'API https://' : 'API http://') + host + ':' + port),
);
function stop() {
  server.close(() => void pool.end());
  setTimeout(() => server.closeAllConnections(), 5000).unref();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
