import { demoVenues, routes } from '@underlocal/contracts';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';

const EMAIL = 'demo@underlocal.test';
const PASSWORD = 'correct-password';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Підміна сервера з SRDP-19: POST /auth/login, GET /venues, GET /venues/:slug.
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const authorized =
    new Headers(init?.headers).get('Authorization') === 'Bearer t';
  if (url.endsWith('/auth/login')) {
    const { email, password } = JSON.parse(String(init?.body));
    return email === EMAIL && password === PASSWORD
      ? json(200, { token: 't' })
      : json(401, { error: 'Invalid credentials' });
  }
  if (url.endsWith('/venues'))
    return authorized ? json(200, demoVenues) : json(401, {});
  const slug = url.match(/\/venues\/([^/]+)$/)?.[1];
  const venue = demoVenues.find((v) => v.slug === slug);
  if (venue) return json(200, venue);
  return json(404, {});
});

beforeEach(() => {
  sessionStorage.clear();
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

async function logIn(password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Пароль'), password);
  await user.click(screen.getByRole('button', { name: 'Увійти' }));
  return user;
}

test('каталог без входу перекидає на форму входу', () => {
  renderAt('/');
  expect(screen.getByRole('heading', { name: 'Вхід' })).toBeInTheDocument();
});

test('неправильний пароль показує помилку і лишає на формі', async () => {
  renderAt(routes.login.uk);
  await logIn('wrong');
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
