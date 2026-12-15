import express, { type ErrorRequestHandler } from 'express';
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
app.use(express.json({ limit: '16kb' }));
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});
app.get('/api/health', (_req, res) => {
  res
    .set('Cache-Control', 'no-store')
    .json({ data: { status: 'ok', mode } } satisfies Health);
});
const failure = (code: string) => ({
  error: { code, requestId: randomUUID() },
});
app.use((_req, res) => {
  res.status(404).json(failure('NOT_FOUND'));
});
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = [400, 413, 415].includes(error.status)
    ? Number(error.status)
    : 500;
  const codes: Record<number, string> = {
    400: 'BAD_REQUEST',
    413: 'TOO_LARGE',
    415: 'UNSUPPORTED_MEDIA',
    500: 'INTERNAL',
  };
  res.status(status).json(failure(codes[status]));
};
app.use(errors);

const server = app.listen(port, '127.0.0.1', () =>
  console.log('API http://127.0.0.1:' + port),
);
function stop() {
  server.close();
  setTimeout(() => server.closeAllConnections(), 5000).unref();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
