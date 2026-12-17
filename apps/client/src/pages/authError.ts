import { ApiError } from '../api';

const seconds = (n: unknown) =>
  typeof n === 'number' && n > 0 ? ` через ${n} с` : ' трохи згодом';

/** Повідомлення українською для помилок входу, реєстрації та коду. */
export function authError(err: unknown, fallback: string) {
  if (!(err instanceof ApiError)) return fallback;
  const { status, body } = err;
  if (status === 401) return 'Неправильний email або пароль';
  if (status === 409) return 'Цей email уже зареєстровано. Увійдіть';
  if (status === 410) return 'Код застарів. Надішліть новий';
  if (status === 429 && 'resendIn' in body)
    return 'Код уже надіслано. Спробуйте ще раз' + seconds(body.resendIn);
  if (status === 429) return 'Забагато спроб. Надішліть новий код';
  if (status === 502) return 'Не вдалося надіслати лист. Спробуйте пізніше';
  if (status === 400 && body.attemptsLeft === 0)
    return 'Неправильний код. Спроби вичерпано, надішліть новий код';
  if (status === 400 && typeof body.attemptsLeft === 'number')
    return `Неправильний код. Залишилось спроб: ${body.attemptsLeft}`;
  if (status === 400 && body.error === 'Invalid email')
    return 'Перевірте адресу пошти';
  if (status === 400) return 'Перевірте введені дані';
  return fallback;
}
