import { execFile } from 'node:child_process';
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createTransport } from 'nodemailer';
import type { Mail } from './index.ts';

const folder = join(process.env.LOCALAPPDATA ?? '', 'Fynway');
const file = join(folder, 'gmail.dpapi');
export const configured = () => !!process.env.LOCALAPPDATA && existsSync(file);

// Windows DPAPI under the current account. Credentials travel only over stdin/stdout.
function protect(input: string, decrypt = false) {
  const command = [
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.Security',
    '$bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::' +
      (decrypt ? 'Unprotect' : 'Protect') +
      "($bytes,$null,'CurrentUser'))",
  ].join(';');
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      join(
        process.env.SystemRoot!,
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe',
      ),
      ['-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, timeout: 6000, maxBuffer: 16384 },
      (err, out) =>
        err || !out.trim()
          ? reject(Error('Credential storage unavailable'))
          : resolve(out.trim()),
    );
    child.stdin?.on('error', () =>
      reject(Error('Credential storage unavailable')),
    );
    child.stdin?.end(input);
  });
}

type Auth = { user: string; pass: string };
export async function storeSender(auth: Auth) {
  const cipher = await protect(
    Buffer.from(JSON.stringify(auth)).toString('base64'),
  );
  await mkdir(folder, { recursive: true });
  const temp = join(folder, randomUUID() + '.tmp');
  try {
    await writeFile(temp, cipher, { flag: 'wx', mode: 0o600 });
    await rename(temp, file);
  } finally {
    await unlink(temp).catch(() => {});
  }
}
let cached: { cipher: string; auth: Promise<Auth> } | undefined;
async function sender(): Promise<Auth> {
  const cipher = await readFile(file, 'utf8');
  if (cached?.cipher === cipher) return cached.auth;
  const auth = protect(cipher, true).then(
    (value) => JSON.parse(Buffer.from(value, 'base64').toString()) as Auth,
  );
  cached = { cipher, auth };
  try {
    return await auth;
  } catch {
    cached = undefined;
    throw Error('Credential storage unavailable');
  }
}
export async function deliver(auth: Auth, mail: Mail) {
  const transport = createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const info = await transport.sendMail({
    from: { name: 'Fynway', address: auth.user },
    to: { name: '', address: mail.to },
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
  if (info.accepted.length !== 1) throw Error('Message rejected');
}
export const gmailMailer = {
  async send(mail: Mail) {
    await deliver(await sender(), mail);
  },
};
