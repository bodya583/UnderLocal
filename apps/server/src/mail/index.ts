import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { gmailMailer } from './gmail.ts';
import { mode } from '../db.ts';
import { sprintHost, mobileProfiles } from '../sprint.ts';
export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

function resendMailer(apiKey: string, from: string): Mailer {
  return {
    async send(mail) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, ...mail, to: [mail.to] }),
      });
      if (!response.ok) {
        throw Error('Mail delivery unavailable');
      }
    },
  };
}

const { RESEND_API_KEY, MAIL_FROM } = process.env;

export const windowsGmail =
  process.platform === 'win32' &&
  !!process.env.LOCALAPPDATA &&
  process.env.FYNWAY_WINDOWS_GMAIL === '1' &&
  mode === 'demo' &&
  process.env.PGDATABASE === 'fynway_demo_mobile' &&
  (mobileProfiles ||
    (!sprintHost && process.env.APP_ORIGIN === 'http://127.0.0.1:4180'));
const local =
  process.env.FYNWAY_LOCAL_MAIL === '1' &&
  mode === 'demo' &&
  (mobileProfiles ||
    (!sprintHost &&
      new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1').hostname ===
        '127.0.0.1'));
export const mailMode =
  (sprintHost && !mobileProfiles) || mode !== 'demo'
    ? null
    : windowsGmail
      ? 'email'
      : local
        ? 'local'
        : RESEND_API_KEY && MAIL_FROM
          ? 'email'
          : null;
export const mailer: Mailer = windowsGmail
  ? gmailMailer
  : mailMode === 'email'
    ? resendMailer(RESEND_API_KEY!, MAIL_FROM!)
    : {
        async send(mail) {
          if (!local) throw Error('Email disabled');
          const folder = join(homedir(), '.fynway', 'mail');
          await mkdir(folder, { recursive: true, mode: 0o700 });
          const file = join(folder, Date.now() + '-' + randomUUID() + '.txt');
          await writeFile(file, mail.text, { flag: 'wx', mode: 0o600 });
          setTimeout(() => void unlink(file).catch(() => {}), 600000).unref();
        },
      };
