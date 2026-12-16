# PostgreSQL · модель даних Fynway

**Пропозиція до P02.** Узгоджуйте назви з реальним репозиторієм. Джерелом зовнішніх форматів лишається [REST v1](API_CONTRACT.md). Схема описує майбутні міграції P05 і P08. У цьому пакеті немає SQL, підключення чи готової БД.

## Як читати зв’язки

Один `place` зберігає постійний ID закладу. Кожне збереження створює повний незмінний знімок `place_revision` з його категоріями, меню й доказами. Вказівник `working_revision_id` визначає поточну чернетку. Гість читає виключно за `published_revision_id`. Для F6 це дві різні ревізії. Один ID закладу переживає всі зміни. Ревізії й дочірні UUID видає сервер.

Позначення `?` означає допустимий NULL. Усі інші поля обов’язкові, окремі умови зазначені нижче. Моменти часу в `timestamptz`, назовні ISO UTC. `Text` і `Media` з API зберігаються як перевірений JSONB відповідної форми. Вкладені масиви валідувати під час запису й читання. Порядок у БД від нуля. Назви SQL можна адаптувати. Для властивостей без указаного вище типу використовуйте UUID для зв’язків, текстові коди для станів і timestamptz для моментів часу.

| Таблиця | Поля, ключі та обмеження |
|---|---|
| team_user | id UUID PK, login_normalized text UNIQUE, password_hash text, active boolean, role text = team, created_at, updated_at. Парольний матеріал не повертається. Вимкнення замість видалення історії |
| place | id UUID PK, version int ≥ 1, working_revision_id UUID, published_revision_id UUID?, ever_published bool, created_at, updated_at. Публічний вказівник вимагає ever_published |
| place_revision | id UUID PK, place_id FK place, UNIQUE(place_id,id), created_at, created_by FK team_user або null для контрольованого початкового наповнення. name Text, address Text?, lat і lng double precision обидва null або обидва скінченні в межах API. average_bill_minor int? > 0, temporary_closed bool, description і kind Text?, photos Media[] як JSONB, public_phone і website text?, hours JSONB, menu_kind enum none/structured/photo, menu_photo Media? |
| category | key text PK, label_uk і label_en text, illustration_key text, sort_order int. Стабільний довідник, обидва підписи обов’язкові |
| place_category | revision_id FK place_revision, category_key FK category. PK із цих двох полів. Зворотний індекс за category_key, revision_id |
| menu_section | revision_id FK place_revision, id UUID, title Text, position int ≥ 0. PK(revision_id,id), UNIQUE(revision_id,position) |
| menu_item | revision_id, section_id, id UUID, name Text, description Text?, portion Text?, price_minor int? ≥ 0, photo Media?, position int ≥ 0. PK(revision_id,id), FK(revision_id,section_id) → menu_section(revision_id,id), UNIQUE(revision_id,section_id,position) |
| revision_source | revision_id FK place_revision, scope profile/bill/hours/menu, kind owner/permitted/field/synthetic, reference text, checked_at timestamptz?, media_permission bool. PK(revision_id,scope). Лише приватне читання |
| catalog_state | singleton_id smallint PK = 1, version bigint ≥ 0. Міграція створює єдиний рядок. Значення API як непрозорий рядок |
| change_log | id UUID PK, actor_id FK team_user, place_id FK place, action create/save/publish/unpublish, version int, occurred_at. UNIQUE(place_id,version). Лише додавання для прикладної ролі. Без тіла запиту |
| team_session | Структура узгоджується з обраним PostgreSQL-сховищем сесій P08. Потрібні непрозорий ключ PK, user_id FK team_user? для анонімного початку, захищений стан CSRF, created_at, last_seen_at, expires_at, absolute_expires_at. Показати відповідність полів адаптера й спосіб відкликання за user_id |

`place.id + working_revision_id` та `place.id + published_revision_id` посилаються на `place_revision(place_id,id)` складеними FK. Для першого запису підготувати обидва UUID, додати place, тоді його ревізію в одній транзакції з відкладеною до COMMIT перевіркою циклічного FK. Додати FK після створення обох таблиць. Публічний NULL дозволений. Відхиляти чужий place та перенесення ID позиції з іншого закладу. У межах одного закладу збережені ID можна повторити в новій ревізії. Заборонити випадкове каскадне знищення історії.

## Інваріанти сервісу

- Відсутня адреса або координати допустимі для чернетки. Для публікації перевірити профіль, адресу, точку, ≥ 1 категорію, наявні факти, права й переклади. Ліміт int 2 147 483 647 копійок. Нуль ціни можливий за явного підтвердження. Валюта UAH та Europe/Kyiv сталі. Відстань і стан відкритості розрахункові.
- Графік має сім різних днів. Перевірити перехід через північ, межу тижня й перекриття. Меню none виключає фото й секції, photo потребує одного дозволеного фото без секцій, structured потребує непорожніх розділів з позиціями без загального фото. Застосувати обмеження §4, зокрема 30 секцій, 300 позицій та 8 фото профілю. Перевіряти цілісність у транзакції. Для міжрядкових умов використовуйте зв’язки та перевірки сервісу з урахуванням [обмежень CHECK](https://www.postgresql.org/docs/current/ddl-constraints.html).
- Перевірки profileAt, billAt, hoursAt і menuAt походять із відповідних checked_at поточної публічної ревізії. Для меню verifiedAt = menuAt. Відсутній доказ дає null. Зміна пов’язаного факту скидає підтвердження до явної перевірки. Посилання й автор приватні.
- visibility = published за активного публічного вказівника, інакше unpublished після першої публікації або draft до неї. Пропозиція для hasPendingChanges — true за відсутності публічної версії або за різних вказівників. Дію Publish окремо обмежити валідацією.
- Індекси на опубліковані place за id, ревізії за place_id та часом, place за updated_at DESC та id, закінчення сесій і user_id. Перевірити фактичний план фільтрів до вибору додаткових індексів. P05 закладає модель без доступних маршрутів запису. P08 підключає доступ.

## Транзакції та відновлення

| Дія | Наслідок одного успішного COMMIT |
|---|---|
| Створити | Версія 1, лише робоча ревізія, ever_published=false, запис журналу |
| Зберегти | Заблокувати place, повторно звірити expectedVersion, змінити робочий вказівник на новий знімок. Версія +1, аудит. Публічна версія й каталог незмінні |
| Опублікувати | Під тим самим контролем перевірити робочу ревізію, прирівняти публічний вказівник до робочого, ever_published=true, версія +1, каталог +1, аудит |
| Зняти | Перевірити активну публікацію й версію, очистити публічний вказівник, зберегти історію, версія +1, каталог +1, аудит |

Усі захищені операції проходять §5. Порушення версії або переходу дає 409, невідповідність перевірок дає 422. За будь-якої помилки відкотити всю дію. Для пошуку зчитати версію каталогу й кандидатів з одного узгодженого знімка, потім відбір, сортування й сторінку за API. Зміни спільного довідника, що впливають на видачу, узгоджуйте з оновленням каталогу.

Перед змінами перевірити ціль і ролі. На порожній тестовій БД виконати міграції, повторний запуск без дублювання та явне наповнення demo. Не змішувати тестові й живі дані. Перед ризикованою міграцією перевірити резервну копію й сумісність старого застосунку. Відновити в окрему порожню БД, відкликати сесії, звірити ключі, кількість, видимість, меню й аудит. Зафіксувати фактичні команди без секретів. Перевірки DB1–DB5 у [матриці](TEST_MATRIX.md).
