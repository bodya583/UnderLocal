import type { Mail } from './index.ts';

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Лист у кольорах Fynway: синій акцент #0038fd, світлий фон, системні шрифти.
export function codeEmail(
  to: string,
  code: string,
  purpose: 'signup' | 'login',
  minutes: number,
): Mail {
  const action =
    purpose === 'signup' ? 'підтвердити реєстрацію' : 'увійти до Fynway';
  const subject = `${code} — ваш код Fynway`;
  const text = [
    `Ваш код, щоб ${action}: ${code}`,
    `Код дійсний ${minutes} хвилин.`,
    'Якщо це були не ви, просто проігноруйте цей лист.',
  ].join('\n\n');
  const html = `<!doctype html>
<html lang="uk"><body style="margin:0;background:#f3f6fc;font-family:Arial,Helvetica,sans-serif;color:#0f2046">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td style="font-size:22px;font-weight:700;color:#0038fd;padding-bottom:24px">Fynway</td></tr>
<tr><td style="font-size:16px;line-height:1.5;padding-bottom:16px">Ваш код, щоб ${escape(action)}:</td></tr>
<tr><td style="font-size:34px;font-weight:700;letter-spacing:8px;padding:16px 0;text-align:center;background:#eaf0ff;border-radius:12px;color:#0f2046">${escape(code)}</td></tr>
<tr><td style="font-size:14px;line-height:1.5;color:#465b7c;padding-top:20px">Код дійсний ${minutes} хвилин. Якщо це були не ви, просто проігноруйте цей лист.</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject, text, html };
}
