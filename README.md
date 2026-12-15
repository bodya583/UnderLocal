# UnderLocal

Демо каталогу закладів. Для запуску потрібні Node.js 24 LTS і pnpm 12.15.0.

## Локальний запуск

Виконайте з кореня репозиторію

```sh
pnpm install
pnpm dev
```

Клієнт відкривається за адресою [localhost:5173](http://localhost:5173).
Запит [GET /health](http://localhost:3000/health) повертає `{"status":"ok"}`.
Щоб змінити порт API, скопіюйте [.env.example](.env.example) у `.env`
в корені, змініть `PORT` і перезапустіть сервер. Без файлу діє порт 3000.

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

## Fynway · Windows PowerShell

У корені UnderLocal використовуйте Node.js 24 LTS і pnpm 12.15.0.
Vite обслуговує клієнт, Express відповідає на запити, а packages/contracts
збирається до запуску обох застосунків. Локальну конфігурацію можна пропустити.

```powershell
pnpm install --frozen-lockfile
if (!(Test-Path .env)) { Copy-Item .env.example .env }
pnpm typecheck
pnpm build
pnpm test
pnpm format:check
pnpm dev
```

Відкрийте [перевірку API](http://127.0.0.1:5173/diagnostics).
Через проксі [GET /api/health](http://127.0.0.1:5173/api/health) повертає
`{"data":{"status":"ok","mode":"demo"}}`. Це перевірка процесу. Доступність
PostgreSQL та /api/ready додасть P05. Для зупинки натисніть Ctrl+C.
Якщо зайнято 3000, змініть PORT у кореневому .env і перезапустіть обидва процеси.
Режим FYNWAY_MODE приймає demo або live і доступний лише серверу.
Змінні VITE_ публічні, для цього запуску вони не потрібні.

Якщо порт 5173 зайнятий, після збірки виконайте в окремих терміналах з кореня
`pnpm --filter @underlocal/server dev` та `pnpm --filter @underlocal/client dev --port 5174`.
Після збірки `node tests/connection.mjs` у Chrome перевіряє зупинку й повтор
на ізольованих портах 43617 і 43762. Для Edge задайте `$env:CHANNEL = "msedge"`.
[Специфікація](docs/fynway/README.md) · [Аудит](docs/fynway/AUDIT.md) · [Нотатки гілки](docs/fynway/progress).
