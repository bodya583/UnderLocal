import { codeLength } from '@underlocal/contracts';
import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import type { AuthCopy } from '../pages/authCopy';

/** Шість окремих комірок для коду: автоперехід, Backspace назад, вставка. */
export function CodeInput({
  value,
  onChange,
  t,
}: {
  value: string;
  onChange: (code: string) => void;
  t: AuthCopy;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: codeLength }, (_, i) =>
    /\d/.test(value[i] ?? '') ? value[i] : '',
  );
  // Порожня комірка зберігається як пробіл, щоб цифри не зсувалися.
  const emit = (next: string[]) =>
    onChange(
      next
        .map((d) => d || ' ')
        .join('')
        .trimEnd(),
    );
  const focus = (i: number) =>
    boxes.current[Math.max(0, Math.min(codeLength - 1, i))]?.focus();

  function fill(from: number, text: string) {
    const incoming = text.replace(/\D/g, '');
    if (!incoming) return;
    const next = [...digits];
    for (let i = 0; i < incoming.length && from + i < codeLength; i++)
      next[from + i] = incoming[i];
    emit(next);
    focus(from + incoming.length);
  }

  function handleKey(i: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[i] && i > 0) {
      event.preventDefault();
      const next = [...digits];
      next[i - 1] = '';
      emit(next);
      focus(i - 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focus(i - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focus(i + 1);
    }
  }

  function handlePaste(i: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    fill(i, event.clipboardData.getData('text'));
  }

  return (
    <fieldset className="code-boxes">
      <legend>{t.codeLabel}</legend>
      <div>
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              boxes.current[i] = el;
            }}
            aria-label={t.digit(i + 1)}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            pattern="[0-9]*"
            autoFocus={i === 0}
            value={digit}
            data-filled={digit ? '' : undefined}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => handleKey(i, e)}
            onPaste={(e) => handlePaste(i, e)}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, '');
              if (typed.length > 1)
                return fill(i, typed.slice(digit ? 1 : 0) || typed);
              const next = [...digits];
              next[i] = typed;
              emit(next);
              if (typed) focus(i + 1);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
