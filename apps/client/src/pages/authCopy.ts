import {
  codeLength,
  minPasswordLength,
  type Locale,
} from '@underlocal/contracts';

const uk = {
  loginTitle: 'Вхід',
  loginLead:
    'Увійдіть, щоб переглянути каталог закладів. Ми надішлемо код на пошту.',
  email: 'Email',
  password: 'Пароль',
  login: 'Увійти',
  loggingIn: 'Входимо…',
  noAccount: 'Немає облікового запису?',
  toRegister: 'Зареєструватися',
  registerTitle: 'Реєстрація',
  registerLead:
    'Створіть обліковий запис. Код підтвердження прийде на вашу пошту.',
  repeat: 'Повторіть пароль',
  register: 'Зареєструватися',
  sendingCode: 'Надсилаємо код…',
  haveAccount: 'Уже маєте обліковий запис?',
  strength: 'Надійність:',
  levels: ['Слабкий', 'Середній', 'Надійний', 'Дуже надійний'],
  tooShort: `Слабкий (потрібно щонайменше ${minPasswordLength} символів)`,
  passwordHint: `Щонайменше ${minPasswordLength} символів. Великі літери, цифри й символи роблять пароль надійнішим.`,
  shortPassword: `Пароль має містити щонайменше ${minPasswordLength} символів`,
  mismatch: 'Паролі не збігаються',
  codeTitle: 'Код із пошти',
  codeSent: `Ми надіслали ${codeLength}-значний код на`,
  codeValid: 'Він дійсний 10 хвилин.',
  codeLabel: 'Код підтвердження',
  digit: (n: number) => `Цифра ${n} з ${codeLength}`,
  confirm: 'Підтвердити',
  checking: 'Перевіряємо…',
  resendIn: (s: number) => `Надіслати ще раз через ${s} с`,
  resend: 'Надіслати код ще раз',
  resent: 'Новий код надіслано',
  changeEmail: 'Змінити email',
  errors: {
    login: 'Не вдалося увійти. Спробуйте ще раз',
    register: 'Не вдалося зареєструватися. Спробуйте ще раз',
    verify: 'Не вдалося перевірити код. Спробуйте ще раз',
    resend: 'Не вдалося надіслати код. Спробуйте ще раз',
    credentials: 'Неправильний email або пароль',
    taken: 'Цей email уже зареєстровано. Увійдіть',
    expired: 'Код застарів. Надішліть новий',
    wait: (s?: number) =>
      'Код уже надіслано. Спробуйте ще раз' +
      (s ? ` через ${s} с` : ' трохи згодом'),
    locked: 'Забагато спроб. Надішліть новий код',
    mail: 'Не вдалося надіслати лист. Спробуйте пізніше',
    noAttempts: 'Неправильний код. Спроби вичерпано, надішліть новий код',
    wrongCode: (n: number) => `Неправильний код. Залишилось спроб: ${n}`,
    badEmail: 'Перевірте адресу пошти',
    invalid: 'Перевірте введені дані',
  },
};

const en: typeof uk = {
  loginTitle: 'Sign in',
  loginLead: 'Sign in to browse the venue catalogue. We will email you a code.',
  email: 'Email',
  password: 'Password',
  login: 'Sign in',
  loggingIn: 'Signing in…',
  noAccount: 'No account yet?',
  toRegister: 'Sign up',
  registerTitle: 'Sign up',
  registerLead: 'Create an account. We will email you a confirmation code.',
  repeat: 'Repeat password',
  register: 'Sign up',
  sendingCode: 'Sending code…',
  haveAccount: 'Already have an account?',
  strength: 'Strength:',
  levels: ['Weak', 'Moderate', 'Strong', 'Very strong'],
  tooShort: `Weak (at least ${minPasswordLength} characters required)`,
  passwordHint: `At least ${minPasswordLength} characters. Uppercase letters, numbers and symbols make it stronger.`,
  shortPassword: `Password must be at least ${minPasswordLength} characters`,
  mismatch: 'Passwords do not match',
  codeTitle: 'Code from email',
  codeSent: `We sent a ${codeLength}-digit code to`,
  codeValid: 'It is valid for 10 minutes.',
  codeLabel: 'Confirmation code',
  digit: (n: number) => `Digit ${n} of ${codeLength}`,
  confirm: 'Confirm',
  checking: 'Checking…',
  resendIn: (s: number) => `Resend in ${s} s`,
  resend: 'Resend code',
  resent: 'A new code has been sent',
  changeEmail: 'Change email',
  errors: {
    login: 'Could not sign in. Please try again',
    register: 'Could not sign up. Please try again',
    verify: 'Could not check the code. Please try again',
    resend: 'Could not send the code. Please try again',
    credentials: 'Wrong email or password',
    taken: 'This email is already registered. Sign in instead',
    expired: 'The code has expired. Request a new one',
    wait: (s?: number) =>
      'A code was just sent. Try again' + (s ? ` in ${s} s` : ' a bit later'),
    locked: 'Too many attempts. Request a new code',
    mail: 'Could not send the email. Please try later',
    noAttempts: 'Wrong code. No attempts left, request a new code',
    wrongCode: (n: number) => `Wrong code. Attempts left: ${n}`,
    badEmail: 'Check the email address',
    invalid: 'Check the entered data',
  },
};

export type AuthCopy = typeof uk;

// Той самий ключ, що й у перемикача мови Fynway (prototype/locale.tsx у
// codex/fynway-mvp): вибір EN у налаштуваннях перекладає і ці екрани.
const fynwayLocaleKey = 'fynway.locale.v1';

export function authCopy(locale: Locale): AuthCopy {
  if (locale === 'en') return en;
  try {
    return localStorage.getItem(fynwayLocaleKey) === 'en' ? en : uk;
  } catch {
    return uk;
  }
}
