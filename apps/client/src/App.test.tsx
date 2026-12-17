import { demoVenues, routes } from '@underlocal/contracts';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';

const EMAIL = 'demo@underlocal.test';
const PASSWORD = 'correct-password';
const CODE = '123456';
const challenge = (email: string) => ({
  challengeId: '00000000-0000-4000-8000-000000000001',
  email,
  resendIn: 60,
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Підміна сервера: вхід і реєстрація надсилають код, /auth/verify видає токен.
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const authorized =
    new Headers(init?.headers).get('Authorization') === 'Bearer t';
  if (url.endsWith('/auth/login')) {
    const { email, password } = JSON.parse(String(init?.body));
    return email === EMAIL && password === PASSWORD
      ? json(200, challenge(email))
      : json(401, { error: 'Invalid credentials' });
  }
  if (url.endsWith('/auth/register')) {
    const { email } = JSON.parse(String(init?.body));
    return email === EMAIL
      ? json(409, { error: 'Email already registered' })
      : json(201, challenge(email));
  }
  if (url.endsWith('/auth/verify')) {
    const { code } = JSON.parse(String(init?.body));
    return code === CODE
      ? json(200, { token: 't' })
      : json(400, { error: 'Invalid code', attemptsLeft: 4 });
  }
  if (url.endsWith('/auth/resend')) return json(200, challenge(EMAIL));
  if (url.endsWith('/venues'))
    return authorized ? json(200, demoVenues) : json(401, {});
  const slug = url.match(/\/venues\/([^/]+)$/)?.[1];
  const venue = demoVenues.find((v) => v.slug === slug);
  if (venue) return json(200, venue);
  return json(404, {});
});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

async function submitCredentials(password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Пароль'), password);
  await user.click(screen.getByRole('button', { name: 'Увійти' }));
  return user;
}

async function enterCode(
  user: ReturnType<typeof userEvent.setup>,
  code: string,
) {
  await user.type(await screen.findByLabelText('Цифра 1 з 6'), code);
  await user.click(screen.getByRole('button', { name: 'Підтвердити' }));
}

async function logIn(password: string) {
  const user = await submitCredentials(password);
  await enterCode(user, CODE);
  return user;
}

test('каталог без входу перекидає на форму входу', () => {
  renderAt('/');
  expect(screen.getByRole('heading', { name: 'Вхід' })).toBeInTheDocument();
});

test('неправильний пароль показує помилку і лишає на формі', async () => {
  renderAt(routes.login.uk);
  await submitCredentials('wrong');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Неправильний email або пароль',
  );
  expect(screen.getByLabelText('Пароль')).toBeInTheDocument();
});

test('після входу видно каталог із сервера', async () => {
  renderAt(routes.login.uk);
  await logIn(PASSWORD);
  for (const venue of demoVenues) {
    expect(await screen.findByText(venue.name)).toBeInTheDocument();
    expect(screen.getByText(venue.address)).toBeInTheDocument();
  }
  expect(screen.getByText('150–350 грн')).toBeInTheDocument();
  expect(screen.getByText('Чек невідомий')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Обране/ })).toHaveAttribute(
    'href',
    routes.favorites.uk,
  );
});

test('фільтр за тегом звужує список, «Скинути» повертає всі, клік відкриває заклад', async () => {
  renderAt(routes.login.uk);
  const user = await logIn(PASSWORD);
  await screen.findByText('Ранок');
  const list = () => within(screen.getByRole('list')).getAllByRole('link');

  await user.click(screen.getByRole('button', { name: 'Фільтри' }));
  let sheet = screen.getByRole('dialog', { name: 'Фільтри' });
  await user.click(within(sheet).getByRole('button', { name: 'Страви' }));
  await user.click(
    within(sheet).getByRole('button', { name: 'Хочу · Випічка' }),
  );
  await user.click(within(sheet).getByRole('button', { name: /Показати · 1/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(list()).toHaveLength(1);
  expect(screen.getByText('Тиха булочна')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /Фільтри/ }));
  sheet = screen.getByRole('dialog', { name: 'Фільтри' });
  await user.click(within(sheet).getByRole('button', { name: 'Скинути' }));
  await user.click(within(sheet).getByRole('button', { name: 'Закрити' }));
  expect(list()).toHaveLength(demoVenues.length);

  await user.click(screen.getByRole('button', { name: 'Фільтри' }));
  sheet = screen.getByRole('dialog', { name: 'Фільтри' });
  await user.click(within(sheet).getByRole('button', { name: 'Кава' }));
  await user.click(within(sheet).getByRole('button', { name: /Показати · 1/ }));
  expect(list()).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: 'Скинути все' }));
  expect(list()).toHaveLength(demoVenues.length);

  await user.click(screen.getByText('Двір'));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Двір' }),
  ).toBeInTheDocument();
  expect(screen.getByText(demoVenues[2].address)).toBeInTheDocument();
});

test('після пароля просить код із пошти, неправильний код показує помилку', async () => {
  renderAt(routes.login.uk);
  const user = await submitCredentials(PASSWORD);
  expect(
    await screen.findByRole('heading', { name: 'Код із пошти' }),
  ).toBeInTheDocument();
  expect(screen.getByText(EMAIL)).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: /Надіслати ще раз через 60 с/ }),
  ).toBeDisabled();
  await enterCode(user, '000000');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Неправильний код. Залишилось спроб: 4',
  );
  expect(sessionStorage.getItem('underlocal.token')).toBeNull();
});

test('реєстрація надсилає код і після підтвердження відкриває каталог', async () => {
  renderAt(routes.register.uk);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'new@underlocal.test');
  await user.type(screen.getByLabelText('Пароль'), 'new-password');
  await user.type(screen.getByLabelText('Повторіть пароль'), 'new-password');
  await user.click(screen.getByRole('button', { name: 'Зареєструватися' }));
  expect(await screen.findByText('new@underlocal.test')).toBeInTheDocument();
  await enterCode(user, CODE);
  expect(await screen.findByText('Ранок')).toBeInTheDocument();
});

test('реєстрація перевіряє паролі і зайнятий email', async () => {
  renderAt(routes.register.uk);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Пароль'), 'new-password');
  await user.type(screen.getByLabelText('Повторіть пароль'), 'other-password');
  const submit = screen.getByRole('button', { name: 'Зареєструватися' });
  await user.click(submit);
  expect(screen.getByRole('alert')).toHaveTextContent('Паролі не збігаються');
  expect(fetchMock).not.toHaveBeenCalledWith(
    expect.stringMatching(/register$/),
    expect.anything(),
  );

  await user.clear(screen.getByLabelText('Повторіть пароль'));
  await user.type(screen.getByLabelText('Повторіть пароль'), 'new-password');
  await user.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Цей email уже зареєстровано',
  );
});

test('оцінка пароля росте від слабкого до дуже надійного', async () => {
  renderAt(routes.register.uk);
  const user = userEvent.setup();
  const input = screen.getByLabelText('Пароль');
  const level = () => screen.getByRole('meter').getAttribute('aria-valuetext');
  await user.type(input, 'abc');
  expect(level()).toBe('Слабкий (потрібно щонайменше 8 символів)');
  await user.clear(input);
  await user.type(input, 'abcdefgh');
  expect(level()).toBe('Слабкий');
  await user.type(input, 'A1');
  expect(level()).toBe('Середній');
  await user.type(input, '!');
  expect(level()).toBe('Надійний');
  await user.type(input, 'Long#9');
  expect(level()).toBe('Дуже надійний');
});

test('код вводиться в шість комірок, вставка заповнює всі', async () => {
  renderAt(routes.login.uk);
  const user = await submitCredentials(PASSWORD);
  const first = await screen.findByLabelText('Цифра 1 з 6');
  await user.type(first, '12');
  expect(screen.getByLabelText('Цифра 2 з 6')).toHaveValue('2');
  expect(screen.getByLabelText('Цифра 3 з 6')).toHaveFocus();
  await user.keyboard('{Backspace}');
  expect(screen.getByLabelText('Цифра 2 з 6')).toHaveValue('');
  await user.click(first);
  await user.paste('654321');
  expect(
    [1, 2, 3, 4, 5, 6].map(
      (n) =>
        (screen.getByLabelText(`Цифра ${n} з 6`) as HTMLInputElement).value,
    ),
  ).toEqual(['6', '5', '4', '3', '2', '1']);
  expect(screen.getByRole('button', { name: 'Підтвердити' })).toBeEnabled();
});

test('англійська мова з налаштувань Fynway перекладає реєстрацію', () => {
  localStorage.setItem('fynway.locale.v1', 'en');
  renderAt(routes.register.uk);
  expect(screen.getByRole('heading', { name: 'Sign up' })).toBeInTheDocument();
  expect(screen.getByLabelText('Repeat password')).toBeInTheDocument();
});
