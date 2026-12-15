# UnderLocal

Демо каталогу закладів. Для запуску потрібні Node.js 24 LTS, pnpm 12.15.0 та Docker Compose.

## Локальний запуск

Скопіюйте [.env.example](.env.example) у `.env` у корені. Заповніть
`PGPASSWORD`, `DEMO_PASSWORD` та `JWT_SECRET` окремими випадковими значеннями.
Для кожного можна виконати `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Пароль PostgreSQL задається під час першого створення тому.

Виконайте з кореня репозиторію

```sh
pnpm install
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Клієнт відкривається за адресою [localhost:5173](http://localhost:5173).
Запит [GET /health](http://localhost:3000/health) повертає `{"status":"ok"}`.
Vite пересилає запити `/api` до локального сервера на порту `PORT`.
Для окремого хостингу задайте `VITE_API_URL` під час збірки клієнта й
`DATABASE_URL` у середовищі сервера та команд роботи з БД.

## API та демоакаунт

`pnpm db:seed` оновлює акаунт за `DEMO_EMAIL` і сім закладів Житомира
з SRDP-18 за `slug`. Після зміни `DEMO_PASSWORD` запустіть seed повторно.
Для входу використовуйте значення з локального `.env`.

- `POST /auth/login` приймає JSON `{ email, password }` і повертає `{ token }` або 401.
- `GET /venues` повертає масив `Venue`. Межі чека можуть бути відсутні окремо.
- `GET /venues/e2-cafe` повертає один заклад. Для невідомого slug API повертає 404.

Сторінки можуть використовувати [спільний клієнт](apps/client/src/api.ts).
Виклик `login(email, password)` зберігає токен на дві години в межах сесії вкладки.
`getVenues()`, `getVenue(slug)` і `request<T>(path, options)` додають Bearer-токен
автоматично. Для обробки помилок перевіряйте `ApiError.status`, для виходу викликайте `logout()`.

## Сторінки клієнта

| Маршрут         | Файл                                              |
| --------------- | ------------------------------------------------- |
| `/`             | [Каталог](apps/client/src/pages/CatalogPage.tsx)  |
| `/venues/:slug` | [Заклад](apps/client/src/pages/VenuePage.tsx)     |
| `/favorites`    | [Обране](apps/client/src/pages/FavoritesPage.tsx) |
| `/login`        | [Вхід](apps/client/src/pages/LoginPage.tsx)       |

Приклад сторінки закладу — [/venues/ranok](http://localhost:5173/venues/ranok).
Вхід та обране поки що мають лише заголовки.

## Спільні дані

Клієнт і сервер можуть імпортувати [тип і приклади](packages/contracts/src/index.ts)

```ts
import { demoVenues, type Venue } from '@underlocal/contracts';
```

Три заклади та посилання на меню вигадані. Межі чека вказані в гривнях.
Невідомі ціни та відсутнє посилання на меню мають значення `null`.
`pnpm dev` збирає пакет перед запуском застосунків і стежить за змінами.

## Збірка та форматування

- `pnpm build` збирає спільний пакет, клієнт і сервер у відповідні каталоги `dist`.
- `pnpm format:check` перевіряє форматування через Prettier.
- `pnpm format` застосовує спільні правила форматування.
