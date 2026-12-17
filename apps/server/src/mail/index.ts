export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

// Без ключа листи не надсилаються, а код друкується в консоль сервера,
// щоб вхід і реєстрація працювали локально.
const consoleMailer: Mailer = {
  async send(mail) {
    console.log(
      '[mail] to=%s subject=%s\n%s',
      mail.to,
      mail.subject,
      mail.text,
    );
  },
};

// Resend (https://resend.com): один HTTP-запит, ключ і адреса відправника з .env.
function resendMailer(apiKey: string, from: string): Mailer {
  return {
    async send(mail) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, ...mail, to: [mail.to] }),
      });
      if (!response.ok) {
        throw new Error(
          `Resend ${response.status}: ${(await response.text()).slice(0, 200)}`,
        );
      }
    },
  };
}

const { RESEND_API_KEY, MAIL_FROM } = process.env;
export const mailer: Mailer =
  RESEND_API_KEY && MAIL_FROM
    ? resendMailer(RESEND_API_KEY, MAIL_FROM)
    : consoleMailer;
