import { minPasswordLength } from '@underlocal/contracts';
import type { AuthCopy } from '../pages/authCopy';

/** 0 слабкий, 1 середній, 2 надійний, 3 дуже надійний. */
export function passwordScore(password: string) {
  if (password.length < minPasswordLength) return 0;
  const kinds = [/[a-zа-яіїєґ]/, /[A-ZА-ЯІЇЄҐ]/, /\d/, /[^\p{L}\d]/u].filter(
    (re) => re.test(password),
  ).length;
  const points =
    kinds + (password.length >= 12 ? 1 : 0) + (password.length >= 16 ? 1 : 0);
  if (points <= 2) return 0;
  if (points === 3) return 1;
  if (points === 4) return 2;
  return 3;
}

export function PasswordStrength({
  password,
  t,
  id,
}: {
  password: string;
  t: AuthCopy;
  id: string;
}) {
  const score = passwordScore(password);
  const label =
    password && password.length < minPasswordLength
      ? t.tooShort
      : t.levels[score];
  return (
    <div className="strength" id={id} data-score={password ? score : undefined}>
      {password && (
        <>
          <div className="strength-row" aria-live="polite">
            <span>{t.strength}</span>
            <strong>{label}</strong>
          </div>
          <div
            className="strength-bar"
            role="meter"
            aria-label={t.strength}
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={score + 1}
            aria-valuetext={label}
          >
            <span />
          </div>
        </>
      )}
      <small>{t.passwordHint}</small>
    </div>
  );
}
