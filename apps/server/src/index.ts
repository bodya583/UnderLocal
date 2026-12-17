import { endpoints } from '@underlocal/contracts';
import express from 'express';
import { login, register, resendCode, verifyCode } from './controllers/auth.ts';
import { getVenue, listVenues } from './controllers/venues.ts';

const app = express();
const port = Number(process.env.PORT ?? 3000);
app.use(express.json({ limit: '16kb' }));

app.get(endpoints.health, (_req, res) => {
  res.json({ status: 'ok' });
});

app.post(endpoints.login, login);
app.post(endpoints.register, register);
app.post(endpoints.verifyCode, verifyCode);
app.post(endpoints.resendCode, resendCode);
app.get(endpoints.venues, listVenues);
app.get(endpoints.venueBySlug, getVenue);

app.listen(port, () => {
  console.log(`API http://localhost:${port}`);
});
