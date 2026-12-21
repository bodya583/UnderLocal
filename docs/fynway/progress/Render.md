# Запуск на Render

21.12.2026 · Codex · codex/fynway-mvp · dc5217e

GitHub на п’ять комітів попереду (f24f44b). Перевіряємо окремо.
Локальні правки site.ts, release.mjs і нотатки AdminLogin та Neon зберігаємо.
До змін serve.mjs замінює PORT, а index.ts слухає лише локальну адресу.

До правки node --test tests/render.mjs пройшов локально й виявив збій у режимі Render.
За RENDER=true використовуємо PORT і 0.0.0.0, адресу HTTPS беремо з RENDER_EXTERNAL_URL
з пріоритетом над попередньою адресою APP_ORIGIN. Локальний SITE_PORT збережено.

Після правки pnpm run build і node --test tests/render.mjs успішні на обох
версіях (2/2 кожна, перевірено /health і HTML на /). В окремій копії f24f44b
також пройшов pnpm install --frozen-lockfile. Vite попередив про розмір чанків.
Prettier для зміненого коду і git diff --check пройшли. Дані не змінювали.
Очікує огляду. Далі узгодити зміни з GitHub, після публікації окремо
перевірити Render, /api/ready та вхід через HTTPS. Деплой не виконували.
