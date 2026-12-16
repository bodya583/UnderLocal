# Fynway · UnderLocal

Пошук закладів Житомира двома мовами. React, Vite, Express, TypeScript та PostgreSQL. У демонстраційному режимі використовуються вигадані заклади, умовні адреси й ілюстрації. У [карті Житомира](http://127.0.0.1:4173/explore?view=map) географія реальна. MapLibre завантажує векторні дані [© OpenStreetMap](https://www.openstreetmap.org/copyright) для Житомира з [локальної копії Geofabrik](docs/fynway/progress/Map.md) під час перегляду.

## Запуск на Windows

Потрібні Node.js 24, pnpm 12.15.0 і порожня локальна PostgreSQL. Нижче наведено варіант із запущеним Docker для першого встановлення в чистому клоні. Для власної PostgreSQL та повторного запуску див. [інструкцію оператора](docs/fynway/LOCAL.md). Не копіюйте .env.example перед db:init.

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm db:init
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Відкрийте [Fynway](http://127.0.0.1:5173/) на 127.0.0.1. Для зупинки натисніть Ctrl+C. Vite передає /api на порт 3000. /api/health перевіряє процес, /api/ready перевіряє підключення до бази. Не передавайте приватні значення через змінні VITE_.

| Адреса                                      | Призначення                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| / та /explore                               | Швидкий пошук, карта, список, таблиця                                                 |
| /places/:id та /places/:id/menu             | Заклад і меню                                                                         |
| /saved                                      | Обране. У демоверсії доступні реєстрація, вхід та синхронізація між пристроями        |
| /owner/places та /team/claims               | Кабінет представника закладу й перевірка заявок командою в деморежимі                 |
| /team/login та /team/places                 | Вхід команди та редактор. Для створення облікового запису потрібен локальний оператор |
| /catalog, /venues/:slug, /favorites, /login | Початковий окремий київський приклад UnderLocal                                       |
| /diagnostics                                | Перевірка API                                                                         |

## Перевірки

Виконайте `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`. Після запуску на чистому демонаборі перевірте у другому вікні PowerShell

```powershell
node tests/connection.mjs
node tests/public.mjs
node tests/shell.mjs
node tests/point.mjs
node tests/catalogue.mjs
node tests/records.mjs
node tests/saved.mjs
node tests/prototype.mjs
```

Остання команда перевіряє погоджені жести та макет на інтегрованому сайті. Браузерні перевірки потребують Chrome. Додаткові перевірки локального Docker `node tests/resilience.mjs`, `node apps/server/test/access.mjs` створюють окремі БД. [План](docs/fynway/README.md) · [Перебіг роботи](docs/fynway/progress) · [Локальна база та відновлення](docs/fynway/LOCAL.md).

## Зібраний сайт

Після налаштування бази й `pnpm build` виконайте `pnpm start`. Відкрийте [локальний показ](http://127.0.0.1:4173/). Додаткові перевірки після збірки — `node tests/release.mjs` і `$env:BASE_URL='http://127.0.0.1:4173'; node tests/performance.mjs`. [Демонстрація та межі запуску](docs/fynway/DEMO.md) · [Перевірки](docs/fynway/QA.md).
