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
