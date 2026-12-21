import express from 'express';
import { randomBytes } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { windowsGmail } from './index.ts';
import { configured, deliver, storeSender } from './gmail.ts';
import { sprintHost } from '../sprint.ts';

const origin = 'http://127.0.0.1:4180';
const route = '/setup-mail';
export function setupMail(app: express.Express) {
  if (!windowsGmail || sprintHost || process.env.APP_ORIGIN !== origin) {
    app.all(route, (_req, res) => res.sendStatus(404));
    return;
  }
  let nonce = randomBytes(32).toString('hex');
  let connecting = false;
  const page = (message = '', done = false) => `<!doctype html>
<html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Пошта Fynway</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f6f4;color:#112147;font:16px/1.5 "Segoe UI",sans-serif}
main{max-width:480px;margin:8vh auto;padding:32px;background:white;border:1px solid #dedfe3;border-radius:24px}
header{display:flex;align-items:center;gap:10px;color:#0a3cff;font-weight:700}
h1{font-size:27px;line-height:1.2;margin:24px 0 8px}p,small{color:#4a5974}label{display:block;font-weight:600;margin:20px 0 0}
input,button,.go{display:block;font:inherit;width:100%;border:1px solid #b4bac7;border-radius:12px;padding:12px;margin:6px 0}
input{font-weight:400}input:focus{outline:2px solid #0a3cff}a{color:#0735cf}button,.go{background:#0a3cff;color:white;cursor:pointer;font-weight:600;margin:24px 0 8px;text-align:center;text-decoration:none}
button:hover,.go:hover{background:#002edb}strong{color:#a10c2b}small{display:block;font-size:14px}
</style><main><header>Fynway</header>
${
  done
    ? '<h1>Пошту підключено</h1><p>Gmail прийняв пробний лист. Перевірте вхідні та папку «Спам». Тепер код можна запитати з телефона або комп’ютера.</p><a class="go" href="/register">Перейти до реєстрації</a>'
    : `<h1>${configured() ? 'Змінити відправника' : 'Підключити Gmail'}</h1>
<p>З цієї адреси користувачі отримуватимуть коди входу й реєстрації. Для Fynway краще використати окрему скриньку.</p>
${message ? '<strong role="alert">' + message + '</strong>' : ''}
<form method="post" action="/setup-mail" autocomplete="off">
<input type="hidden" name="token" value="${nonce}">
<label>Адреса відправника<input type="email" name="email" placeholder="name@gmail.com" required maxlength="254" autocomplete="off"></label>
<label>Пароль додатка Google<input type="password" name="secret" placeholder="xxxx xxxx xxxx xxxx" required maxlength="32" autocomplete="new-password"></label>
<small><a href="https://myaccount.google.com/apppasswords" rel="noopener noreferrer" target="_blank">Створити пароль для Fynway ↗</a><br>Потрібна двоетапна перевірка. Не вводьте основний пароль Google.</small>
<button>Надіслати собі лист і підключити</button>
<small>Після успішної відправки дані буде зашифровано для вашого облікового запису Windows на цьому ПК.</small>
</form>`
}</main></html>`;
  app.use(route, (req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    });
    if (
      req.socket.remoteAddress !== '127.0.0.1' ||
      req.headers.host !== '127.0.0.1:4180'
    )
      return res.sendStatus(404);
    if (
      req.method === 'POST' &&
      (req.get('origin') !== origin ||
        !req.is('application/x-www-form-urlencoded'))
    )
      return res.sendStatus(403);
    next();
  });
  app.get(route, (req, res) =>
    res.send(page('', req.query.done === '1' && configured())),
  );
  app.post(
    route,
    rateLimit({
      limit: 5,
      windowMs: 300000,
      message: 'Зачекайте 5 хвилин перед наступною спробою.',
    }),
    express.urlencoded({ extended: false, limit: 1024, parameterLimit: 3 }),
    async (req, res) => {
      if (req.body?.token !== nonce || connecting)
        return res
          .status(409)
          .send(page('Оновіть сторінку й повторіть спробу.'));
      const user = String(req.body.email ?? '')
        .trim()
        .toLowerCase();
      const pass = String(req.body.secret ?? '').replace(/\s/g, '');
      if (!/^[a-z0-9.]+@gmail\.com$/.test(user) || !/^[a-z]{16}$/.test(pass))
        return res
          .status(422)
          .send(page('Перевірте адресу Gmail і 16 літер пароля додатка.'));
      connecting = true;
      const auth = { user, pass };
      try {
        const text =
          'Пошту Fynway підключено для надсилання кодів реєстрації та входу.';
        await deliver(auth, {
          to: user,
          subject: 'Перевірка пошти Fynway',
          text,
          html: '<p>' + text + '</p>',
        });
        await storeSender(auth);
        nonce = randomBytes(32).toString('hex');
        res.redirect(303, route + '?done=1');
      } catch (e) {
        const msg =
          (e as { code?: string }).code === 'EAUTH'
            ? 'Gmail відхилив вхід. Перевірте адресу й пароль додатка для цієї скриньки.'
            : 'Підключення не вдалося. Перевірте доступ до Gmail і повторіть спробу.';
        res.status(502).send(page(msg));
      } finally {
        connecting = false;
      }
    },
  );
}
