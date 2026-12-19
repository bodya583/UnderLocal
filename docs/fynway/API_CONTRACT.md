# Fynway · REST v1 · P02 baseline

**Пропозиція для спільної роботи.** Один контракт забезпечує однакові ціни, фільтри й ID в редакторі, каталозі та на карті. Окрема опублікована версія захищає гостей від неперевірених змін. Координати гостя передаємо в тілі запиту й не записуємо в історію. У P02 команда фіксує версію контракту до поділу робіт. Нижче наведено точні англомовні позначення для агента.

## 1 · Conventions

All paths are relative to the same origin. The logical version is v1, path prefix `/api`. JSON UTF-8. GET never mutates business data. The team-session bootstrap may issue an anti-CSRF session cookie. Require application/json for bodies. Success is `{"data":T}` with optional `meta` as specified below. Failure is `{"error":{"code":"VALIDATION","fields":[{"path":"origin","code":"ORIGIN_REQUIRED"}],"requestId":"…"}}`. Omit fields if none. Use a generated opaque requestId. No echoed values, SQL, exception strings or credentials. Dot paths use zero-based indexes. Dates for instants are UTC ISO 8601 with Z. IDs are opaque canonical UUID strings, except stable lowercase ASCII category keys and locale codes. Invalid ID syntax → 400. Valid but unavailable public ID → indistinguishable 404. Unknown write fields fail closed. No client-supplied actor, role, publication flag or audit times.

| HTTP | error.code | Meaning |
|---|---|---|
| 400 / 415 / 413 | BAD_REQUEST / UNSUPPORTED_MEDIA / TOO_LARGE | Syntax, request type, bounded body |
| 401 | AUTH_REQUIRED / SESSION_EXPIRED / INVALID_CREDENTIALS | Same login failure for all invalid accounts. Missing cookie may be indistinguishable from expiry |
| 403 | FORBIDDEN / CSRF_REJECTED | No active permission or unsafe request |
| 404 | NOT_FOUND | Absent or non-public resource |
| 409 | VERSION_CONFLICT / INVALID_TRANSITION | Stale version or invalid state change |
| 422 | VALIDATION | Field codes REQUIRED, RANGE, STEP, FORMAT, UNKNOWN_CATEGORY, ORIGIN_REQUIRED, OVERLAP, UNVERIFIED, UNSAFE_LINK, DUPLICATE, UNKNOWN_FIELD |
| 429 / 500 / 503 | RATE_LIMITED / INTERNAL / UNAVAILABLE | Respect Retry-After when supplied. Retry safe reads only |

For a field validation failure, error.code is VALIDATION and the specific reason is fields[i].code. Client-only conditions include OFFLINE, NETWORK, LOCATION_DENIED, LOCATION_TIMEOUT, LOCATION_UNAVAILABLE, TILE_ERROR, INVALID_FILTER and MISSING_ORIGIN. Localize all codes and unknown-code fallback. Proposed ceilings are 16 KiB for search/login, 512 KiB for editing and 100 results per page maximum. Validate object depth, collection sizes, ranges and text lengths before persistence. Reject duplicate query keys for scalar params. Never trust shared types without server runtime validation.

### Authority and public output · D16 proposal for P02

Record request schema, allowed actor, server decision, success fields, failure and evidence for each route. Separate the public router and read service from the team router, authorization and draft service. One process is a cost-conscious pilot choice with a shared failure boundary. It does not provide infrastructure isolation. Keep interfaces narrow enough for later separation. Never make a guest obtain a team session to read a menu.

| Operation | Server decision | Response boundary |
|---|---|---|
| Guest search, place and menu reads | Validate input, search only published revisions, compute eligibility and distances from stored data | Build an allowlisted public response. Filter out draft, source references, operator details and private contacts even if the caller has a team cookie |
| Team session and login | Apply the explicit bootstrap and login exceptions in §5. Authenticate on the server | Session state and CSRF token only to the session client. No credential or password hash in output |
| Team reads | Check active membership before reading private data | Allowlisted editor shapes only, never serializing the whole persistence model |
| Team writes | Check session, origin, CSRF, role, input, version and publication rules as applicable. Derive actor and audit fields on the server | Return the operation-specific result, or a structured failure without partial writes |

UI checks may give immediate feedback. A client flag cannot make a record published, set a role or mark source evidence valid. An unchanged authenticated session must not widen a public projection. Use tests A7–A9 on isolated records.

## 2 · Search, navigation and privacy

One state owner. `filters` is the search payload below without page/pageSize. `draftFilters` is disposable. `view` is map or list. `selectedPlaceId` is UUID or null. `viewport`, list offset, focus return target and `originKind` (device/manual) stay in memory. Filter panel Cancel restores applied values. Apply commits atomically and resets pages. Preserve a selected ID only if still matched. Keep an origin in memory across navigation and locale changes, clear explicitly or on tab reload. Avoid persisting origin, free text, precise viewport or result distances to storage, URLs, history.state, telemetry and logs. Store a random history entry key with an in-memory return snapshot if helpful.

URL allowlist on `/explore` is `view=map|list`, `category`, `averageBillMaxMinor`, `radiusMeters`, `selected` (maps to selectedPlaceId). Omit nulls. Never put q, lat, lng or origin here. Ignore and strip unsupported values with replace, localize invalid known filters. A reloaded radius without a point becomes pending. Ask for a point or explicit removal before applying it. Offer an unfiltered-by-distance preview clearly announcing the inactive radius. Never infer the viewer's position. When a selected ID is outside loaded pages, resolve it only through matching paged results or offer a direct public detail link. Never inject an unmatched pin. A link contains only allowed filters, view and optional public ID. No guarantee of identical results without the in-memory query and origin. Use one Back step for selection, replace on A→B. Avoid a history entry per drag, keystroke or language switch.

### Map boundary · D11

OpenFreeMap supplies the OpenStreetMap-derived basemap. MapLibre GL JS renders it in the browser. No change to REST payloads or PostgreSQL coordinate fields. Use one bidirectional adapter between Point {lat,lng} and [longitude,latitude] arrays per [MapLibre LngLat](https://maplibre.org/maplibre-gl-js/docs/API/classes/LngLat/). Example O maps to [28.65,50.25]. Device and manual input use the same conversion. Preserve destination order lat,lng for the separate external directions URL.

A dedicated Fynway GeoJSON source contains one feature per loaded public place with the stable ID, point and minimal display fields. Use separate, ephemeral app layers for the origin, radius and highlight. Neither background POIs nor rendered feature queries determine search membership or count. Do not enable camera-to-URL synchronization or send app filters to the tile provider. The visible map area can still be inferred from tile requests.

### POST /api/places/search · public read · no-store

Synthetic request body. Coordinates are a test input, with no claim about a real place.

```json
{
  "q": "",
  "category": "coffee",
  "averageBillMaxMinor": 20000,
  "radiusMeters": 1000,
  "origin": { "lat": 50.25, "lng": 28.65 },
  "page": 1,
  "pageSize": 50
}
```

- Missing optional filters default to null, q to empty, page to 1 and pageSize to 50. Integers only for money, radius and pagination. page ≥ 1, pageSize 1–100. Max 80 characters in trimmed q. Normalize Unicode NFC, collapse spaces, lowercase consistently for both languages. Literal case-insensitive substring on public original and verified translated place names and addresses. Treat %, _ and backslash literally. No dish search in v1. Same results in both locales. One nullable category, exact membership. Combine predicates with AND. A place may have several categories, return it once. Category keys identify food offered, not establishment type.
- Money uses integer kopiykas everywhere, UAH only. API bounds for active `averageBillMaxMinor` are 5000–100000 in steps of 5000. UI converts whole hryvnias exactly once. Pass known estimates ≤ max. Exclude null when capped, include null uncapped. Never derive from dish means. Actual bill > 0 if known. Menu price ≥ 0 if known. Accept zero only when explicitly sourced as free. Storage cap 2,147,483,647 minor units per value. Reject excess decimal places and negative values.
- `origin` is null or finite latitude [−90,90] and longitude [−180,180]. Active radius 500–5000 m in steps of 250 requires origin. A point alone computes distances without restricting the set. Haversine with Earth radius 6,371,000 m, radians, clamped intermediate [0,1]. Compare **unrounded** meters ≤ radius. Round to nearest meter only for response. Null distance without origin. This is straight-line distance. No ETA.
- For a small measured pilot, query published candidates with bounded text/category/bill predicates, compute exact radius and sort on the server **before** count and slicing. If full candidate scans become costly, measure, add a safe bounding prefilter then reassess PostGIS. Deterministic order by raw distance ascending when origin exists, then by id ascending. Without origin order by id ascending. No locale-dependent client reorder.
- 200 `data: PlaceSummary[]` and `meta: {page,pageSize,total,hasMore,catalogVersion,mode}`. total counts all filtered matches. A page beyond the end is empty. mode is demo or live, from server configuration. catalogVersion is an opaque revision string changed transactionally on publish/unpublish. Read rows and version under one consistent snapshot. Both map and list consume the same cumulative pages keyed by ID. Show “loaded / total” and Load more in both modes. If catalogVersion differs across pages, discard mixed pages and refetch page 1 with notice. No hidden viewport filter. Abort or ignore late responses by request generation.
- Read via POST to keep exact origin out of query strings. No persistence, analytics or body logs. Redact proxy/error logs too. Rate-limit separately from protected writes. No shared caching. Never pull unpublished data into the browser for filtering.

### Example response to the search above

Synthetic F1 only. The version value is an example token, not a real server observation. Use the same shapes when swapping the early fixture adapter for HTTP.

```json
{
  "data": [{
    "id": "00000000-0000-4000-8000-000000000001",
    "name": {"original":"Тест F1","lang":"uk","translation":"Test F1"},
    "address": {"original":"Умовна точка F1","lang":"uk","translation":null},
    "categoryKeys": ["coffee","lunch"],
    "point": {"lat":50.25,"lng":28.65},
    "averageBillMinor": 20000,
    "currency": "UAH",
    "distanceMeters": 0,
    "temporaryClosed": false,
    "menuKind": "structured",
    "checks": {
      "profileAt":"2026-12-14T10:00:00Z",
      "billAt":"2026-12-14T10:00:00Z",
      "hoursAt":"2026-12-14T10:00:00Z",
      "menuAt":"2026-12-14T10:00:00Z"
    }
  }],
  "meta":{"page":1,"pageSize":50,"total":1,"hasMore":false,"catalogVersion":"fixture-1","mode":"demo"}
}
```

A missing point on a request with an active radius is a field validation failure with HTTP 422.

```json
{"error":{"code":"VALIDATION","fields":[{"path":"origin","code":"ORIGIN_REQUIRED"}],"requestId":"fixture-request-1"}}
```

## 3 · Read models

Notation `?` after a type means nullable. Return explicit nulls and empty arrays. Use named shapes consistently in schemas and contract tests.

| Name | Fields |
|---|---|
| Text | `{original:string,lang:"uk"\|"en",translation:string?}`. Translation is the reviewed value for the other language. Use original for names without approved variants. No machine filling |
| Category | `{key,label:{uk,en},illustrationKey,order}`. Both UI labels required. Seed catalog managed through reviewed changes to shared reference data. Editor assigns/removes links |
| Point | `{lat:number,lng:number}` |
| Media | `{assetKey,alt:Text}`. Resolve via permitted same-origin manifest only. No arbitrary upload or remote fetch |
| Day | `{weekday:1..7,state:"unknown"\|"closed"\|"intervals",intervals:[{start,end,endDayOffset:0\|1}]}` |
| Checks | `{profileAt,billAt,hoursAt,menuAt}`. Each instant nullable. Genuine review only. In demo mode simulation must be marked throughout |
| PlaceSummary | `{id,name:Text,address:Text,categoryKeys:string[],point:Point,averageBillMinor:int?,currency:"UAH",distanceMeters:int?,temporaryClosed:boolean,menuKind:"none"\|"structured"\|"photo",checks:Checks}` |
| PlaceDetail | PlaceSummary with distanceMeters null on direct GET, plus `{description:Text?,kind:Text?,photos:Media[],publicPhone:string?,website:string?,hours:Day[],zone:"Europe/Kyiv",publishedAt,revisionId}`. Reuse distance only from matching search context |
| Item | `{id,name:Text,description:Text?,portion:Text?,priceMinor:int?,photo:Media?}`. Preserve verified quantity and units |
| Section | `{id,title:Text,items:Item[]}`. Array order defines display order |
| Menu | `{placeId,revisionId,currency:"UAH",kind,sections:Section[],photo:Media?,verifiedAt:instant?}`. kind uses menuKind values. none → empty sections and no photo. photo → permitted labelled image only. structured → nonempty sections with items. No fabricated transcription |

| Public GET | 200 data | Edge |
|---|---|---|
| `/api/health` | `{status:"ok",mode}` | Liveness, no credentials or stack. Add `/api/ready` in P05 for DB readiness, 503 if unavailable |
| `/api/categories` | Category[] in order then key | Keep keys stable. No food data → empty catalog still works |
| `/api/places/:id` | PlaceDetail | Only current published revision, 404 if hidden |
| `/api/places/:id/menu` | Menu | 200 kind none for published place without menu. 404 for hidden place |

Use `meta.mode` on public content responses, no-store mutable data for the pilot. If detail/menu revision IDs disagree, refresh the pair once, then offer a retry. A later 404 clears the preview and stale menu. Do not display another place’s previous response on route change.

### Weekly hours and freshness

Seven unique ISO weekdays, Monday = 1. Local wall times HH:mm, 00:00–23:59, intervals [start,end). Zero offset requires end > start. Offset 1 crosses midnight, end ≤ start, duration ≤ 24 hours. Equal times with offset 1 only for explicitly verified full-day service. Unknown or closed days have no intervals starting that day. Intervals state requires ≥ 1. Disallow overlaps including Sunday spill into Monday. An explicit previous-day tail remains valid on a closed-start day. Display the tail or a next-day marker to avoid ambiguity.

Temporary closure overrides all. Convert an actual instant to Europe/Kyiv calendar weekday and minute via Intl, 00–23 hour cycle. Check today's starts and yesterday's tail. A covering interval yields open. If no match and today's or yesterday's hours are unknown, use unknown conservatively. Otherwise closed. If time zone conversion fails, show schedule only. Refresh at minute boundaries and resume from background. No invented exceptions. Menu check age > 30 × 24 hours is a **proposal** for a warning, not automatic invalidation. Null verification date → unverified. Never substitute updatedAt. Show actual review date for each known field.

## 4 · Private models and transitions

**Storage proposal.** Place holds id, version (starts at 1), workingRevisionId, publishedRevisionId nullable, everPublished and change timestamps. Use immutable revisions or equivalent isolated snapshots. A revision owns its texts, address, coordinates, optional fields, hours, menu and sources. Normalize Category, PlaceCategory, MenuSection and MenuItem with foreign keys and order. Small validated Text, hours and verification groups may be JSONB with documented validation. Scope stable child IDs to a revision. Constrain cross-place pointers, duplicates, enum values, money and coordinates. Index publication lookup, category joins, revision children and session expiry. Include TeamUser, session store, catalog revision counter and append-only ChangeLog (actor, place, action, version, timestamp). No secret payload in logs. Keep source notes private. Use migrations in Git. No startup auto-reset or automatic demo seed.

`Draft` contains only name, address, categoryKeys, point, averageBillMinor, temporaryClosed, description, kind, photos, publicPhone, website, hours, menu and sources. Menu input is kind, ordered sections and photo. No derived fields. New section/item IDs may be omitted on first save. Server assigns and returns IDs, checks existing IDs belong to this place. Permit missing address/point as null and empty assignments before publication. Draft requires name, while the other inputs are optional on creation. On PUT send the full working state, using nulls for optional facts. Omitted optional values reset to their defaults. Default unknown hours, no menu, null optional values, false closure. Store sources as entries `{scope:"profile"|"bill"|"hours"|"menu",kind:"owner"|"permitted"|"field"|"synthetic",reference,checkedAt,mediaPermission}`. At most one current entry per scope, checkedAt nullable, mediaPermission boolean. Keep permitted reference concise and private. No private identification documents. Field changes invalidate old checks unless explicitly reverified. Capture genuine checkedAt on explicit review, never future dates. Synthetic sources only in isolated demo DB.

Proposed guards — names/titles ≤ 140, address ≤ 240, long text ≤ 2000, links ≤ 2048, private reference ≤ 500 characters. Nonempty trimmed values when supplied. Max 8 place images, 30 sections, 300 items total and 8 intervals per day. Public website HTTPS only, no embedded credentials, unsafe schemes or arbitrary HTML. Public phone validated separately, construct tel links safely. Reject unknown assets, missing alt text or missing rights. No raw photo uploads. Do not echo private sources in a public DTO.

`EditorRecord = {id,version,visibility:"draft"|"published"|"unpublished",hasPendingChanges,working:Draft,publishedRevisionId,updatedAt}`. First save creates only working data. Editing published data changes working pointer only. Publish requires reviewed profile including name, valid address, checked coordinates, permitted source, ≥1 category, review of any supplied bill, hours or menu, translation review and media rights. Missing facts may remain null, including menu. Publish points public at working. Unpublish clears public pointer and preserves work. Reject publishing unchanged current revision and unpublishing a hidden record. Save/publish/unpublish each increment version atomically using expectedVersion, write audit in the same transaction, bump catalogVersion for public changes only. Failed checks roll back everything. On 409 fetch current version and compare explicitly. No force overwrite.

### Editorial checks · D18 proposal

Use existing private profile evidence, without adding a new public field. Human reviewers check that a real food or coffee point exists at the stated address, compare the pin, check potential duplicates and confirm that the business contact is intended for publication. Proximity or an identical coordinate alone is insufficient for merging. A website, owner account or received menu is unnecessary for a checked profile.

When the address or point changes, invalidate the working profile check. The service must not silently carry the previous checkedAt into the edited location. Require the existing explicit review step for that changed profile. Publishing without it returns 422 VALIDATION with UNVERIFIED on the profile source. A draft edit by itself preserves the current public pointer. If the old location is known to be wrong, the team can explicitly unpublish while investigating. Recheck related evidence before reusing it. The server verifies the recorded review and transition. Actual existence requires human verification.

## 5 · Session and private API

| Method and path | Request | Success |
|---|---|---|
| GET `/api/team/session` | No body | 200 `{user:null\|{id,role:"team"},csrfToken}`. Issue anonymous anti-CSRF session for sign-in only |
| POST `/api/team/login` | `{login,password}` | 200 authenticated session shape. Rotate session ID and CSRF token |
| POST `/api/team/logout` | `{}` | 200 `{signedOut:true}`, revoke session, expire cookie |
| GET `/api/team/places?page=1&pageSize=50` | Team only | 200 rows `{id,name,version,visibility,hasPendingChanges,updatedAt}[]` with page,pageSize,total,hasMore in meta. updatedAt descending then id |
| GET `/api/team/places/:id` | Team only | 200 EditorRecord |
| POST `/api/team/places` | `{draft:Draft}` | 201 EditorRecord |
| PUT `/api/team/places/:id` | `{expectedVersion,draft:Draft}` | 200 EditorRecord. Full working replacement including menu in one transaction |
| POST `/api/team/places/:id/publish` | `{expectedVersion}` | 200 EditorRecord |
| POST `/api/team/places/:id/unpublish` | `{expectedVersion}` | 200 EditorRecord |

- Same-origin browser, local Vite proxy, no permissive credentialed CORS. Require exact configured Origin and session-bound unpredictable `X-CSRF-Token` on all team mutations including login and logout. Session and admin responses no-store. Missing authentication on protected routes → 401 before business validation, authenticated but disabled or disallowed → 403 or revocation. Check active team membership server-side per operation. No mutation through GET, public signup, owner role, password in Git or frontend secrets.
- Server-side PostgreSQL sessions. Host-only HttpOnly SameSite=Lax cookie with Path=/, Secure on HTTPS, explicit loopback-only development exception. Trust proxy only for the verified hop configuration. Propose 30 min idle, 8 h absolute expiry. Rotate on login, destroy on logout, revoke on disable/reset. Provision/reset through local operator-only interactive CLI, masked password input, no password argument or printed secret. Use maintained password hashing and middleware per TECH_CHECKS. No bespoke crypto.
- Bound login attempts per IP and normalized account, writes per actor and reads per client. Proposed pilot thresholds 10 failed attempts per 15 min and 60 writes/min, tune with tests. Avoid leaking existence. No raw client details in persistent logs. Return 429 and retry guidance. Keep unsaved copy only in memory for same-user reauthentication, wipe on explicit logout or identity change. Network ambiguity after write → refetch and reconcile before any retry, especially create.
- Separate least-privilege runtime and migration roles. Refuse demo seeding against live targets. Back up before risky migration, restore into a blank isolated database and verify links, counts and visibility. Revoke old sessions after recovery. Test matrix defines required behavioral evidence.

## 6 · v3.0 implementation notes

Map these shapes to [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) before parallel implementation. The kit version does not change the REST version. Treat revision_id on menu children as a storage boundary. Never expose revision sources, password material, session storage or operator details through public schemas. The prototype consumes only sanitized P02 responses. No extra public endpoints.

The optional [OPEN_NOW brief](prompts/optional/OPEN_NOW_PROMPT.txt) is outside this baseline. The default search has no openNow field, minute token or refresh interval. Only a coordinated extension may introduce these. Separate item price filtering belongs to P17. Never change averageBillMaxMinor to implement it.

## P15 · Пропозиції та виправлення в локальному показі

Схеми запитів і типи відповідей визначено в `packages/contracts/src/suggestions.ts`. Типові відповіді помилок відповідають спільному контракту. Без активного `FYNWAY_SUGGESTIONS=1` у `demo` змінювати звернення неможливо.

- `GET /api/suggestions/status` повертає `{data:{enabled:boolean}}`. За недоступності цієї відповіді клієнт приховує додаткові кнопки.
- `POST /api/suggestions` приймає JSON з того самого джерела без входу. Поля для нової точки — `kind=new`, `field=place|branch`, `name`, `address`, `lang`, необов’язкове `note`. Виправлення — `kind=correction`, `placeId`, `revisionId`, `field=hours|address|relocation|closed|duplicate|menu|other`, `note`. Для `field=price` додайте `itemId` й `priceMinor` у копійках. Коли ціна невідома, передайте null і примітку. Перевіряються опублікована версія та належність позиції. Відповідь 202 з `{data:{received:true}}` однакова для прийнятого й повторного звернення. Жодних приватних ID чи рішень у відповіді.
- `GET /api/team/suggestions?status=pending&page=1` або `status=closed` повертає до 20 звернень і `meta.hasMore`. `GET /api/team/suggestions/places?q=...` повертає до 30 кандидатів для зіставлення з назвою й адресою. Обидва запити вимагають чинного сеансу команди.
- `POST /api/team/suggestions/:id/review` вимагає сеансу команди, чинного CSRF і поля `expectedVersion`. Для `action=reject` потрібна `reason`, для `merge` — `targetId` і `targetVersion`, для `draft` з ціною — `targetVersion`. Результат — `{data:{status,resultId}}`. Рішення, версія, журнал і можлива чернетка записуються однією транзакцією. Помилка 409 вимагає повторної перевірки. Для прихованої цілі повертається 404, для некоректних полів 422.
- У локальному показі пропонується 12 спроб на хвилину з однієї IP-адреси в одному процесі. Після 429 слід дочекатися наступного інтервалу. Максимум 500 символів у примітці. Через 30 днів звернення виключається з черги. Очищення виконується під час запуску та щогодини, поки модуль увімкнено. Журнал дій команди не містить тексту звернення. Публічний запуск вимагає окремого рішення щодо модерації, зберігання та лімітів.

## P16 · Пропозиція для ізольованої демонстрації

`GET /api/offline/places/:id` доступний тільки за `FYNWAY_PWA=1` на локальному сервері з клієнтом у режимі demo через HTTPS або loopback. Дозволені лише початкові опубліковані синтетичні ревізії з тестового набору. Відповідь `{data:{id,name,address,averageBillMinor,fetchedAt,expiresAt}}` без сеансу, з `Cache-Control: no-store`. Час у форматі ISO UTC, строк до 24 годин. Після згоди браузер окремо зберігає тільки перевірені поля data. Статус 404 або 410 видаляє копію, 400 означає некоректний UUID. Повторна перевірка під час відновлення мережі. Для live права і строки поки не погоджені.

## P17 · Локальне розширення для синтетичних меню

Діє лише за `FYNWAY_MODE=demo` та `FYNWAY_DISH_SEARCH=1`. Сервер позначає HTML через `meta[name=fynway-dishes]`. Без цієї можливості клієнт не надсилає додаткові поля, сервер відхиляє їх з 422 UNKNOWN_FIELD. Основний формат відповіді збережений.

`POST /api/places/search` приймає окремо `q` для назви або адреси закладу та `dishQuery` до 80 символів для назви позиції. Пошук враховує оригінал і переклад з чинною перевіркою. `itemPriceMaxMinor` — невід’ємна ціла кількість копійок включно, або null. Невідома ціна не проходить обмеження. `averageBillMaxMinor` окремо обмежує середній чек закладу.

`dishRequirements` приймає унікальні значення `lactoseFree`, `meatFree`, `noSugar`, `vegan`, `dairyFree`, `nutFree`. Старе `sugarFree` позначає відсутність доданого цукру. Для пошуку в меню можна передати `dishCategories` з однією чи кількома альтернативами `coffee`, `lunch`, `dessert`, `breakfast`, `fastfood`. Назва, ціна, категорія страви, позначки позиції та склад перевіряються разом до пагінації закладів. Вибірка читає лише структуровану частину поточної опублікованої ревізії. `matchedDishes` всередині кожного результату містить id, revisionId, name, priceMinor, звичайні типи їжі або напою і за наявності declaration. Кілька збігів в одному меню займають один рядок у видачі.

Для внутрішнього редактора доступне необов’язкове `menu.sections[].items[].verification` із закритим reference, translationReviewed та declaration. Публічна declaration містить checkedAt, expiresAt, vegan (yes/no/unknown), crossContact (possible/unknown) та substances (lactose, meat, sugar, milk, treeNuts). Кожне значення — present, absent або unknown. Відсутній запис рівнозначний unknown. Відомості чинні від checkedAt включно до expiresAt невключно. Пропозиції власників не можуть містити verification. Перехід до позиції меню використовує `/places/{id}/menu?item={itemId}&revision={revisionId}`. За розбіжності інтерфейс попереджає про зміну й не підсвічує позицію.

## P18 · Зручності в режимі demo

За `FYNWAY_AMENITIES=1` та `FYNWAY_MODE=demo` сервер додає в HTML `meta[name=fynway-amenities]`. Вимкнений модуль приховує інтерфейс, повертає 404 для запиту покриття та 422 UNKNOWN_FIELD для поля amenities у запиті пошуку.

- `GET /api/amenities` повертає total та known за ключем для всього опублікованого каталогу. Відомими є чинні відповіді yes і no. Для локального показу пропонується виводити перемикач за наявності мінімум п’яти таких відповідей і покриття щонайменше половини каталогу.
- `POST /api/places/search` приймає необов’язковий словник `amenities`. Наприклад, `{"amenities":{"wifi":"yes","generator":"yes"}}`. Перевірка всіх ключів відбувається до поділу на сторінки. Пропуск ключа знімає обмеження. Значення unknown окремо шукає непідтверджені, відсутні або прострочені відомості. У посиланні `/explore?view=map&amenities=wifi:yes,generator:yes` застарілі ключі пропускаються з попередженням. Невідомий ключ у запиті API спричиняє помилку валідації.
- `GET /api/places/{id}` містить публічний словник amenities. Для кожного запису передаються state, scope, checkedAt і необов’язковий validUntil. Після строку дії повертається unknown. Пропущений запис теж означає unknown. На касі перевіряються card і cash, біля головного входу stepFree і ramp, у залі pets і wifi, для приміщення generator. Пандус не описує доступність всього закладу. Генератор означає тільки наявність обладнання.
- У чернетці команди `amenities` додатково містить приватне reference для кожного запису. Без джерела або з майбутньою датою перевірки збереження відхиляється. Для зміни наявного запису потрібна повторна перевірка. Після зміни адреси чи точки попередні перевірки без оновлення вилучаються. Власник не може передати власні підтвердження. Гостьове читання використовує лише опубліковану версію.

## P19 · Приватна черга фотографій у demo

Модуль діє за `FYNWAY_MEDIA=1` у режимі demo без `FYNWAY_SPRINT_HOST`, після міграції 006. Для редактора сервер додає `meta[name=fynway-media]`. Маршрути команди вимагають чинної сесії, зміни також вимагають правильного Origin і X-CSRF-Token. Власники та гості не отримують доступу до черги.

- `POST /api/team/media/:place/upload?item=<uuid>` приймає тіло JPEG або PNG з відповідним Content-Type, без multipart і URL. Без item фото належить закладу. Ідентифікатор страви має бути в робочій версії закладу. Ліміти становлять 5 МіБ, 16 млн пікселів, 8192 пікселі на сторону та 64 активні фото на заклад. Успіх повертає 201 і запис зі статусом pending. Можливі 413, 415, 422 і 409 PHOTO_LIMIT.
- `GET /api/team/media/:place` повертає записи з полями id, itemId, width, height, status, alt і rights. Відхилені й відкликані записи без контенту видно до семи днів. `GET /api/team/media/:asset/preview` повертає приватну мініатюру до видалення.
- `POST /api/team/media/:asset/approve` для pending приймає JSON з rights, confirmed=true, alt формату Text та translationReviewed. Для непорожнього перекладу потрібне translationReviewed=true. `POST /api/team/media/:asset/reject` для pending та `POST /api/team/media/:asset/revoke` для approved приймають `{}` і видаляють обидві копії, опис та джерело. Повторний чи несумісний перехід повертає 409.
- `draft.photoIds` передає впорядкований список унікальних ідентифікаторів схвалених файлів того самого закладу. До восьми фото закладу, перше стає обкладинкою. Одна фотографія на збережену страву. Застосовуються наявні перевірки версії та публікації. У пропозиціях власників і при вимкненому модулі передавати поле заборонено.
- `GET /api/media/:asset/preview` та `GET /api/media/:asset/picture` повертають WebP лише за чинним схваленням та посиланням у публічній версії. Для страви обов'язкова наявність у цій же версії меню. Інакше 404 для коректного UUID. Відповіді мають `Cache-Control: no-store`.
- Публічні cover, photos і photo страви використовують assetKey, alt та для керованих копій assetId, width і height. Приватні поля, права й черга не передаються. Старі об’єкти assetKey + alt залишаються сумісними. При вимкненні модуль не додає публічних полів чи маршрутів, чергове збереження зберігає чинні зв’язки.

## P20 · QR-код меню й переходи на сайти партнерів

Модуль вмикається сервером через `FYNWAY_MENU_LINKS=1` та `FYNWAY_MENU_ORIGIN`. Потрібен канонічний HTTPS origin без шляху, кінцевого слеша й порту. У demo дозволено лише домени `.test`. Для live потрібен погоджений домен, ідентичний `APP_ORIGIN`. Показ через `FYNWAY_SPRINT_HOST` зберігає звичайну поведінку без P20. Невалідний origin вимикає модуль.

- `GET /api/places/:id` для опублікованого закладу з меню може містити `data.menuAccess`. Поле `url` утворюється з налаштованого origin і шляху `/places/:id/menu`. Масив `orders` містить щонайбільше один запис `{action,provider,url}` на кожну дію pickup та delivery. Поле відсутнє за вимкненої функції або відсутності меню. Пошук, офлайн-копії та відповідь меню зберігають старий формат.
- `GET /api/places/:id/menu-qr.svg` повертає доступний для друку SVG. Необов’язковий параметр `lang=uk|en` вибирає підпис. До QR він не потрапляє. Відповідь береться з public_place за ID. Невідомі параметри чи невалідний ID дають 400, відсутнє меню, невідомий або знятий з публікації заклад і вимкнений маршрут дають 404. Код не містить версії, ціни та параметрів запиту. Друковане посилання завжди відкриває поточну публікацію за наявності. Для опублікованого закладу без меню маршрут меню й далі повертає kind=none.
- Оператор задає `FYNWAY_ORDER_DESTINATIONS` як JSON-масив записів `{placeId,action,provider,url}`. Кожне призначення перевіряється цілком. Немає масок доменів, переадресації за параметром, логінів, портів, query, фрагментів чи закодованих шляхів. Відсутній або помилковий список залишає QR доступним і закриває зовнішні дії.
- Відповідь наявного редактора команди додає `orderOptions` лише для цього закладу. У `draft.orderLinks` записується по одному вибору для кожної дії, з полями action, provider, url і reviewedUrl. Останнє поле містить точну адресу після підтвердження або null. Стороння адреса не проходить збереження. Невідповідне підтвердження скидається. Зміна назви, координат або адреси закладу вимагає повторної перевірки, вилучення меню прибирає всі вибори з робочої версії.
- Поле зберігається в `revision.profile`, підпорядковується звичайним правилам сесії, CSRF, версійності й публікації. Пропозиції власників не містять приватних полів P20. За вимкненого модуля відредагувати orderLinks через запит не можна. Суміжні зміни зберігають вибір, доки не змінився заклад або не вилучено меню.

## P21 · Винятки розкладу й оголошення

У режимі demo з `FYNWAY_CALENDAR=1` сервер додає `meta[name=fynway-calendar]` у зібраний сайт. Без прапорця та в live додаткові поля приховані. Для `POST /api/places/search` дозволено необов’язкове `lateOpen: true`. При вимкненому модулі передавання фільтра повертає 422. У браузері фільтр має параметр `lateOpen=1`.

- `draft.calendar` редактора команди містить масиви `overrides` (до 60) та `notices` (до 40). У кожному записі є приватний reference і nullable checkedAt. Підтвердження в редакторі стосується конкретної версії даних. Сервер ставить час підтвердження, забороняє повторно використати давню позначку для зміненого запису та скидає перевірки при зміні закладу або локації. Джерело потрібне для кожного запису. Для публікації активних і майбутніх записів потрібне підтвердження.
- Виняток задає date у форматі YYYY-MM-DD, state та intervals у форматі тижневого розкладу. Дати унікальні. Тимчасове закриття має пріоритет. Потім застосовується виняток на всю добу, який скасовує всі вчорашні години після півночі. Без винятку діють тижневі інтервали та перехід із попередньої дати. Проміжки не можуть перекриватися. Явний запис unknown унеможливлює відмітку про відкриття. Ліва межа входить до інтервалу, права виключається.
- Оголошення має kind (offer або event), title та terms формату Text, start і end у форматі YYYY-MM-DDTHH:mm за Europe/Kyiv, cancelled. Відхиляються неоднозначні та неіснуючі локальні межі, порожні умови й завершення до початку або в ту саму хвилину. Акції та події можуть тривати паралельно. Вони не змінюють години, середній чек і ціни меню.
- `GET /api/places/:id` повертає публічний calendar чинної версії без джерел, скасованих та завершених оголошень. Вчорашній виняток потрібен для коректної роботи після півночі. Клієнт відрізняє заплановані оголошення від активних і приховує завершені. Редактор зберігає історію до вилучення вручну. Пропозиції власників не можуть передавати calendar.
- Фільтр перевіряє точну хвилину 22:00 поточної дати в Києві до розбиття на сторінки. Враховує підтверджені години та винятки, ігнорує рекламні тексти й відкидає невідомий стан. Дата входить у catalogVersion відфільтрованої відповіді. Після київської півночі активний пошук повторюється.

## P22

Локальна пропозиція правил відгуків. Активація через [окрему демобазу](../../README.md#p22--відгуки-про-заклади). Вимкнено за замовчуванням. Опублікована картка не змінюється, відгуки запитуються окремо. Усі відповіді мають `Cache-Control: no-store`. Схеми належать `@underlocal/contracts/reviews`.

| Запит | Поведінка |
| --- | --- |
| GET `/api/places/:place/reviews?page=1` | Лише опублікований заклад. У `data` передаються `count`, `average` і до шести `items` від найновіших. Кожен містить `id, revision, score, text, lang, updated`. Логін, ID автора, апеляція та скарги приватні. |
| GET або POST `/api/me/reviews/:place` | Активний гостьовий профіль. Повертає `data.member` та власний `data.review` або null. Власний запис доповнено `state, reason, canAppeal`. |
| GET `/api/team/reviews?page=1` | Тільки команда. До шести записів від найстаріших, `more` вказує на наступну сторінку. Черга містить нові тексти, апеляції та опубліковані записи з відкритими скаргами. Доступні заклад, текст апеляції, причини скарг і ознака конфлікту інтересів. |
| POST `/api/team/reviews` | Поля `id, revision, reports, action`. Кількість відкритих скарг та версія повинні збігатися. `approve` або `reject` для нового відгуку чи апеляції. `dismiss` або `hide` для скарг. Успіх повертає `data.ok=true`. |

Усі POST використовують сеанс відповідної ролі, JSON, перевірений Origin та X-CSRF-Token. Для `submit` потрібні `score` від 1 до 5 цілим числом, `text` на 5–1000 символів і `lang` uk або en. Зберігається введений оригінал. Клієнт не може передати статус або автора. Для решти дій обов’язкові `id, revision`.

- Один відгук на пару профілю й закладу. `edit` замінює вміст, закриває попередні скарги та повертає в pending. `remove` фізично видаляє запис разом зі скаргами, після цього дозволено новий відгук.
- `report` вимагає `reason`. Один гість може поскаржитися один раз на редакцію чужого опублікованого тексту. Кількість скарг не змінює видимості. Відмова й приховування вимагають причини `spam`, `privacy`, `abuse` або `offTopic`. Низька оцінка сама по собі допустима.
- `appeal` приймає пояснення у `text` на 5–400 символів після відмови чи приховування. Інший модератор перевіряє рішення один раз. Задоволена апеляція відновлює публікацію. У разі нового приховування право оскаржити виникає знову.
- Представники закладів не мають маршруту модерації. Для команди заборонено рішення за збігом ID, нормалізованого логіна або чинного сеансу автора в цьому браузері. Така сама перевірка стосується представників з активним доступом до закладу. Це не виявляє непов’язані акаунти однієї фізичної особи. Потрібен незалежний контроль повноважень до реального запуску.
- Нові дії гостя, крім видалення, обмежено до 12 за рухому годину. Загальні ліміти приватного API діють і далі. Помилки 401/403 стосуються сеансу або прав, 404 означає недоступний заклад, 409 вимагає оновити дані або вказує на повторну скаргу, 422 означає некоректні поля, 429 вимагає зачекати. За збою мережі перечитати запис перед повтором.
- Агрегати й сторінка читаються з одного знімка БД. Ураховуються лише published від активних гостей. Пропонований поріг середнього становить три відгуки. Нижче порога `average=null`, за відсутності відгуків `count=0`. Округлення до десятих. Немає позначки підтвердженого візиту чи впливу на пошукову видачу.
- Зняття закладу з публікації прибирає стрічку й завдання модерації до повторної публікації. Власний запис можна прочитати й видалити за ID закладу через приватний API. Видалення профілю каскадно прибирає відгуки, апеляції та скарги. У `review_event` лишаються дія, час, ідентифікатори закладу та запису, версія, код причини й модератор. Зв’язок з видаленим гостьовим профілем обнуляється. Журнал не містить текстів, логінів чи токенів.

## P23

Локальний пілот `FYNWAY_WAIT=1` у demo без `FYNWAY_SPRINT_HOST`, міграція 008. Увімкнений сервер додає до HTML `meta[name="fynway-wait"]`. Наявні відповіді каталогу, меню, офлайн-копій та публікації не змінюються. Маршрути використовують `Cache-Control: no-store`. Схеми доступні з `@underlocal/contracts/wait`.

| Метод та шлях | Умова й результат |
| --- | --- |
| GET `/api/places/:id/wait` | Опублікований заклад. Повертає `data.serverNow` та `data.estimate`. Без актуальних даних значення дорівнює null. Поля спостереження — `placeId, minutes, observedAt, expiresAt, source`. Джерело має значення team або venue. Особа, прив’язка і журнал не передаються. |
| GET `/api/team/waits/:id` або `/api/owner/waits/:id` | Чинний сеанс відповідної ролі. Додаткові поля `expectedVersion, placeVersion, canRevoke`. Представник повинен мати чинне право P12 на цей заклад. Фонове читання не продовжує строк бездіяльного сеансу. |
| POST тими самими приватними шляхами | Потрібні JSON, Origin, X-CSRF-Token і обидві версії з GET. Дія `report` приймає `minutes` цілим від 0 до 120 і `observedAt` у вигляді `now` або UTC ISO з мілісекундами. Дія `revoke` приймає тільки дві версії та назву дії. Успіх повертає `data.ok=true`. |

Команда може відкликати поточну оцінку для будь-якого опублікованого закладу. Представник відкликає лише власну оцінку за тією самою прив’язкою P12. Джерело визначає сервер. Повторні записи серіалізуються блокуванням закладу, яке передує читанню останньої версії. Код 409 вимагає перечитати дані та повторно звірити фактичний стан. Коди 401 і 403 означають проблему сеансу, прав або CSRF, 404 — відсутність публікації, 422 — некоректні поля чи час, 429 — ліміт запитів. Невизначений результат запису потребує повторного читання перед наступною дією.

За часом PostgreSQL приймаються лише спостереження за останні 10 хвилин без майбутніх міток і строго новіші за попередню дію. Строк дії закінчується через 10 хвилин від спостереження, незалежно від часу запиту. Нуль означає явно підтверджену відсутність черги. Для історії зберігається окрема подія на повідомлення або відкликання без вільного тексту й координат гостя.

Перевіряється виключно остання подія закладу. Її видимість залежить від актуальної публікації, активності автора та чинності доступу. Відкликання, зняття з публікації, повторна публікація чи втрата прав не повертають старі оцінки. Клієнт віднімає тривалість запиту від залишку часу й очищає значення за таймером, при втраті мережі, згортанні або помилці. Після повернення запитує свіжі дані. Нові рішення на сервері потрапляють у відкриту картку під час наступного опитування. Оцінка не впливає на сортування, час у дорозі чи маршрути.

## P24

Локальна пропозиція для синтетичних закладів. Мета — побачити, які дії в картці обирають гості, що дозволили підрахунок. Показники не визначають кількість людей, фактичних відвідувань, замовлень, продажів або ефективність реклами.

| Показник | Коли додається одиниця |
| --- | --- |
| `profile` | У видимій вкладці щонайменше 700 мс відкрита завантажена повна картка. Короткий перегляд пропускається. |
| `menu` | Щонайменше 700 мс видно завантажене меню з чинною версією картки. Стан без меню пропускається. |
| `directions` | Гість натиснув кнопку переходу до навігації. Чи відкрилася карта, які були початкова точка та шлях, невідомо. |

Сервер вимагає demo, відсутність Sprint та `FYNWAY_ACTIVITY=1`. Для підрахунку додатково потрібні `FYNWAY_ACTIVITY_COLLECT=1`, локальний APP_ORIGIN і середовище поза NODE_ENV=test. Дозволено тільки простір ID прикладів `db:showcase`. Службові F1–F6, сторінки редактора й представника не подають події. Окремих відповідей для реальних закладів немає.

1. Добровільна згода діє у вкладці. До її надання клієнт не запитує дозволів на події. Зберігається лише вибір у sessionStorage. Після вимкнення скасовуються незавершені запити й припиняються нові. Повтор однієї дії для того самого закладу протягом хвилини відсіюється в пам’яті сторінки. Перезавантаження очищає цей захист. Черги офлайн й автоматичних повторних надсилань немає.
2. `POST /api/activity/permit` отримує лише JSON `{"consent":true}` без адреси сторінки чи ID закладу. Сервер відхиляє запити з cookie кабінетів команди або представника, з DNT, Sec-GPC, стороннім Origin чи ознакою попереднього завантаження. Одноразовий дозвіл існує до 10 секунд у пам’яті одного процесу. До нього не записуються дії чи профілі. Ліміт на обидва маршрути разом — 36 запитів на хвилину з однієї адреси, до 1024 невикористаних дозволів на процес.
3. `POST /api/activity/count` використовує X-Activity-Permit, без Cookie, Referer та параметрів URL. Дозволені тільки placeId і kind. Вхідні коди помилок — 403 для відмови або повтору дозволу, 415 для типу вмісту, 422 для полів, 429 для перевищення ліміту. Відповідь 204 не розкриває наявності закладу. Лише опублікований заклад може отримати дію. Додатково потрібні меню для відкриття меню або координати закладу для навігації. Пошук та навігація не чекають відповіді статистики.
4. PostgreSQL збільшує один лічильник за закладом і датою сервера у Europe/Kyiv. У `profile_activity` немає журналу подій, точного часу, ідентифікаторів користувачів, адрес мережі, координат, запитів пошуку чи токенів. Зберігаються поточна доба та 28 завершених днів. Очищення працює при старті й після київської опівночі навіть із вимкненими прапорцями на демосервері. За помилки повтор через годину. Після простою фізичне очищення відбудеться під час наступного успішного запуску.
5. `GET /api/owner/activity/:id` вимагає активний сеанс представника, чинну прив’язку до цього закладу та його публікацію. Без сеансу — 401, без права — 403. Маршрут повертає `data.collecting` і `data.days` з останніми 28 завершеними днями від найновішого. Перегляд за 7 днів вибирає перші сім рядків. Для відсутньої дати `counts=null`. Для наявної дати з нульовим лічильником передається 0. Кожна кількість від 1 до 4 замінюється на null до надсилання, від 5 передається число. Загальних сум, сирих рядків, довільних часових зрізів та об’єднань із даними інших закладів немає. Відповіді API не кешуються.

Поріг застосований до кількості дій. Він не гарантує п’ятьох різних людей. Пілот розраховано на один локальний процес і контрольоване синтетичне середовище. Він не встановлює особу за іншим браузером і не захищає від усіх штучних повторів. Для зовнішнього запуску окремо перевірити правила згоди, журнали інфраструктури, резервні копії, контроль зловживань і ризик упізнавання за малими групами.

## P25

**Пропозиція для локальної перевірки.** `FYNWAY_PROMOTIONS=1` працює тільки в demo поза Sprint. За інших умов немає позначки в HTML і маршрутів P25. Усі відповіді API мають `Cache-Control: no-store`. Немає оплати, довільного тексту, зовнішніх посилань, звіту про кліки чи окремого доступу для представника.

### Команда

`GET /api/team/promotions/:id` повертає в `data` назву опублікованого прикладу, `serverNow`, `placeVersion`, `expectedVersion`, `canReview` і `campaign` або null. Вибір обмежено незміненими публікаціями із `db:showcase` з синтетичним джерелом профілю. Нова чернетка картки не змінює опублікованих даних.

`POST` за тією самою адресою вимагає активного командного сеансу, Origin, JSON і CSRF. До кожної команди додаються обидві версії з останнього читання. Сервер блокує рядок закладу на час операції й повертає оновлений стан. Одночасні зміни чи недозволені переходи дають 409. Неправильні дані дають 422, невідповідний заклад — 404.

| Команда | Умови й результат |
| --- | --- |
| `submit` | `creative` дорівнює `profile-v1` або `menu-v1`. Обов’язкова позначка `disclosure=paid-sample-v1`. Час `start`, `end` у форматі `YYYY-MM-DDTHH:mm` за Києвом. Початок від 15 хв тому до 30 діб наперед. Кінець у майбутньому після початку. До 168 годин. Неоднозначні й неіснуючі хвилини відхиляються. Нове оголошення переходить у `pending`. |
| `approve` | Інший учасник команди перевіряє обидва тексти, позначку, заклад та інтервал і передає `reviewed=true`. Самопогодження дає 403. Стан `scheduled` до початку, потім `active`. |
| `pause`, `resume` | Запланований або активний показ можна призупинити. Відновлення стосується лише чинного погодженого оголошення у стані `suspended`. Строк зберігається. |
| `cancel` | Припиняє розгляд чи показ, включно з призупиненим. Повернути скасоване оголошення можна лише через нову заявку й погодження. |

Міграція 010 додає одну поточну кампанію на заклад. Новий матеріал замінює скасований, прострочений або неактуальний запис зі збільшенням версії. Зміни двомовного тексту чи позначки потребують нової версії шаблону. Історія замінених матеріалів у пілоті не зберігається. Час завершення виключний. Фактична перевірка стану відбувається на сервері при читанні й записі. Щоб побачити рішення іншого учасника в уже відкритому редакторі, виберіть «Оновити стан».

### Гостьовий список

`POST /api/promotions/match` приймає лише `catalogVersion` і `placeIds` від 1 до 100 ідентифікаторів синтетичних закладів із кінцевої вибірки. Клієнт сортує їх за ідентифікатором без передачі рангу, запиту, координат, Cookie чи Referer. Запит не змінює даних. Окремий ліміт 60 запитів за хвилину з адреси. Сервер перевіряє версію каталогу без суфікса дати, стан, час, маркування, обидва командні облікові записи та збіг редакції й точного часу публікації. Повторна публікація тієї самої редакції потребує нового погодження.

У `data` повертаються `serverNow` та `slot` з полями `placeId, creative, disclosure, start, end` або null. За кількох збігів обирається найраніший початок, далі найменший ID. Клієнт повторно звіряє відповідь із видимою вибіркою. Список ID задає область запиту, а не підтверджує, що гість справді ввів певний фільтр. API не видає чернеток і не підтверджує рекламних показів для розрахунків.

Окремий блок над списком пояснює платний характер і причину показу. Пошук, сортування, кількість, картки й карта не залежать від цього запиту. Перевірка виконується при відкритті списку, зміні вибірки або поверненні у вкладку. Поки є показ, клієнт перевіряє його приблизно раз на 10 секунд. Дозвіл діє до 15 секунд з урахуванням часу запиту або до кінця кампанії, залежно від того, що настане раніше. Якщо показу немає, фонових запитів немає. Закриття вкладки, втрата мережі, невалідна відповідь чи збій прибирають блок. Після вимкнення модуля перезавантажте вкладку.

## P26

**Тестова гіпотеза.** `FYNWAY_SUBSCRIPTION_SIMULATOR=1` вмикає симулятор тільки в demo поза Sprint із серверним `APP_ORIGIN` на 127.0.0.1. За інших умов маршруту й позначки в HTML немає. Єдиний ресурс — приватний приклад рекламного макета. Покази P25, пошук, права на редагування та публікацію не перевіряють підписку. Платіжного API, даних карток та приймання зовнішніх подій немає.

`GET /api/team/subscription-simulator` читає тільки стан поточного учасника. `POST` на ту саму адресу приймає JSON із двох полів, наприклад `{"cycle":1,"action":"begin"}`. Обидва вимагають активного командного сеансу, запис додатково перевіряє Origin, CSRF і формат тіла. Параметри URL заборонені. Ідентифікатор учасника та час визначає сервер. Перевірка стану не подовжує бездіяльний сеанс. Відповіді не кешуються.

| Дія | Умова й наслідок |
| --- | --- |
| `begin` | Номер наступного періоду від 1. Якщо немає відкритого періоду, стартує `pending` на п’ять хвилин. |
| `confirm` | Поточний `pending` стає `active`. Строк рахується від старту й не подовжується при підтвердженні. |
| `cancel` | Негайно закриває поточний відкритий період як `cancelled`. У кабінеті потрібне підтвердження. |
| `revoke` | Моделює відкликання доступу. Стан `revoked` остаточний для цього періоду. |
| `expire` | Моделює дострокове завершення. Стан `expired` також обчислюється при кожному зверненні від моменту досягнення кінцевого часу в БД. |
| `outage` | Для відкритого періоду повертає 503 SIMULATED_OUTAGE без запису. В інтерфейсі доступна під час очікування. |

Відповідь `data` містить `simulation=true`, `serverNow`, `result` (read, applied чи ignored), `period` (cycle, status, startedAt, endsAt або null до першого запуску) і `preview` (лише для active, інакше null). Час передається у UTC, у кабінеті відображається за Києвом. Ідентичність події визначають учасник, номер періоду й дія. Дублікати та події минулих періодів повертають поточний стан без повторного надання доступу. Скасування, відкликання чи завершення, що надійшли до підтвердження, закривають період. Пізніше підтвердження його не відкриє. Перший остаточний стан зберігається. Дії щодо ще не створених періодів і пропуск номера відхиляються з 409. Невідома дія чи зайві поля дають 422.

Міграція 011 зберігає лише поточний період на учасника. Транзакційне блокування за учасником упорядковує паралельні запити з різних сеансів. Автоматичне завершення не потребує фонових записів. Перевіряти доступ потрібно через серверний обробник, оскільки сам стовпець status до наступного запису може містити попереднє значення. Відкрита вкладка оновлює стан приблизно кожні 12 секунд під час очікування чи активного доступу, а також при поверненні. Локальний таймер прибирає макет на межі строку. Після невизначеної відповіді клієнт приховує макет і пропонує перевірити стан. Перевірена модель не замінює перевірку автентичності зовнішніх повідомлень.

## P27

**Локальна пропозиція «Обери за мене».** Сервер додає `meta[name="fynway-discovery"]` зі значенням `1` до головної сторінки, `/explore` та `/saved` лише за `FYNWAY_DISCOVERY=1`, у режимі demo і без `FYNWAY_SPRINT_HOST`. Авторизація, права команди, схеми REST, правила публікації й БД залишаються чинними.

Операція читання `pickMatch(set, filters, previous?, random?)` у `@underlocal/contracts/discovery` отримує повну відфільтровану вибірку, ті самі умови та необов’язковий попередній ID. Вона повертає `null` або `{ id, catalogVersion, reason }`. Поле `id` є публічним ідентифікатором закладу. Ключ `reason.key` вибирає текст українською чи англійською. Ключі `dish`, `category`, `feature`, `radius`, `budget` мають відповідно дані збігу позиції меню, категорії, ознаки, відстані у метрах чи середнього чека в копійках. Ключі `query`, `filters`, `catalogue` пояснюють решту випадків без обіцянок безпечності, якості чи поточного графіка.

- Після явної дії гість читає той самий `POST /api/places/search` із тими ж умовами та перевіркою відповідей. Для категорій меню використовується наявний параметр `menuChoices=1`. Запити йдуть без облікових даних і кешування. `allMatches` збирає послідовні сторінки по 50 з одним `catalogVersion`, режимом, розміром сторінки та загальною кількістю. Неповна вибірка, дубль ID чи зміна версії переривають вибір. Після збору застосовуються уточнення звичайного каталогу, зокрема точніший радіус, обидві межі чека й комбінації категорій. Радіус без місця пошуку блокує дію.
- Кожний збіг має однакову ймовірність під час першого вибору. Повтор виключає попередній ID, коли є альтернатива. Додаткові варіанти доступні за запитом, до двох без повтору. Блок P25, обране, попередні перегляди й профіль у вибірці не використовуються. Опублікований заклад із рекламною кампанією має той самий шанс, що й решта. Невідомий чек не задовольняє обмеження бюджету. Без обмеження він показується як невідомий.
- Перед деталями та додатковими варіантами пошук повторюється. Зниклий ID або нова версія припиняють перехід. Якщо публікація зникла вже після звірки, стандартна відповідь 404 на деталі прибирає пропозицію. Після збою можна повторити читання. Порожня видача дозволяє скинути фільтри.
- Точні координати за потреби використовує звичайний пошуковий POST. Модуль не записує їх у URL, історію, сховища браузера чи БД. Поточний вибір тримається в пам’яті для повернення з деталей. Окремого профілю, аналітики виборів, зовнішнього сервісу чи ключа немає. Кількість запитів зростає з кількістю сторінок. До масштабування слід оцінити затримку і можливість перенесення всіх уточнень на сервер.

## P28

**Пропозиція pilot-1.** Тільки локально, якщо `FYNWAY_LOYALTY=1`, режим demo, гостьові профілі увімкнено, Sprint вимкнено, origin і PGHOST на 127.0.0.1, назва БД починається з `fynway_demo`. Перемикач HTML вмикає лише інтерфейс. Сервер обмежує дію синтетичними точками №13 та №14 з `db:showcase`. Оператор бази допускає конкретний гостьовий UUID для однієї точки та чинну прив’язку представника P12 до неї. Після відкликання нова прив’язка потребує нового допуску. Ідентифікатор картки не дає повноважень.

Обидва маршрути використовують чинний сеанс своєї ролі, `X-CSRF-Token` навіть на читанні, `Cache-Control: no-store` і ліміт 45 запитів на хвилину в межах кожного маршруту та загального ліміту приватного API. На POST обов’язкові JSON та точний Origin. Поля тіла перевіряються через `@underlocal/contracts/loyalty`. Код містить 12 великих шістнадцяткових символів і передається лише в тілі запиту чи відповіді. Параметри URL заборонені, `:id` позначає заклад.

| Запит | Правило |
| --- | --- |
| GET `/api/me/loyalty/:id` | Своя картка й історія. До вступу `card=null`. Картка знятої з публікації точки або без уповноваженого оператора призупиняється, вихід доступний. |
| POST `/api/me/loyalty/:id` | `join` із `key`, `rules="pilot-1"`, `consent=true`. Для `leave` потрібні `code,key`. Для `dispute` також `target` — UUID нарахування чи списання. Один запит на перевірку конкретної операції. |
| GET `/api/owner/loyalty/:id` | Представник із допуском до цього опублікованого закладу бачить коди карток, які очікують перевірки. |
| POST `/api/owner/loyalty/:id` | `lookup` за `code`. Дії `issue` (+1 за підтверджений тестовий візит) та `redeem` (−5) приймають `code,key`. Для `reverse` (повне одноразове сторно) та `decline` (відхилення звернення) також потрібен `target` початкової операції. |

Відповідь 200 містить `data` з полями `place,now,card,events,result,rejection`. Картка має поля `code,rules,joined,expires,state,balance`. Доступні стани `active,paused,closed,expired`. Серверний час у UTC, показ за Києвом. Правила діють лише в одному закладі протягом 720 годин після вступу. Залишок обнулюється після закінчення строку чи виходу, зокрема якщо було відкрите звернення. Закриті картки не поновлюються. Нова участь можлива після очищення старої картки з повторною згодою.

`result` повертає `read`, `completed`, `duplicate` або `rejected`. Відхилення `insufficient,expired,closed,alreadyHandled,unavailable` мають нульову зміну балансу. Гість бачить лише власні підтверджені записи з полями `id,action,delta,at,target,rejection`. Відкрите звернення очікує рішення до сторно, відхилення або завершення участі. Оператор бачить і невдалі спроби, ознаку автора `mine` та чергу `pending`. Логіни й ключі повтору не видаються. Непідтверджений мережевий запит не вважається успішним.

Міграція 012. Допуски `loyalty_tester` і `loyalty_operator` для застосунку доступні тільки на читання. Під час вступу транзакція блокує рядок гостя. Операції блокують рядок картки, далі читають час БД та журнал `loyalty_event`. У програмної ролі є лише SELECT та INSERT для журналу. Ключ `key` є UUID однієї дії в межах картки. Однаковий повтор повертає первинне рішення і поточний баланс. Повторне використання ключа іншою дією чи прив’язкою повертає 409. Від’ємний баланс заборонено й під час сторно. Виправлення створює пов’язаний запис. Реєстрація й перегляди не нараховують балів. Правила відображення закладів та публічний пошук незмінні.

Коди помилок охоплюють 401 за відсутнього сеансу, 403 за невідповідних прав чи токена, 404 за невідомого ресурсу, 409 за конфлікту, 410 після строку зберігання, 422 за недійсного тіла, 429 за перевищення ліміту та 503 у разі збою БД. Після 720 годин з моменту закриття або закінчення дії читання історії припиняється. Видалення виконує оператор через `pnpm db:purge-loyalty`, зокрема після вимкнення модуля. Видалення профілю каскадно стирає допуски гостя, картки та події. [Умови перевірки й відкату](../../README.md#p28--картка-візитів).

## P29

Пропозиція локального пілота оновлень. За замовчуванням вимкнений. Потрібні `FYNWAY_NOTIFICATIONS=1`, увімкнений P16, `demo`, клієнт із того самого сервера на 127.0.0.1, локальна БД `fynway_demo*` і відсутність `FYNWAY_SPRINT_HOST`. HTML має маркер `fynway-notifications=local`. Без модуля обидва маршрути дають 404. Правила публікації не змінюються.

- `GET /api/notifications/feed?topic=catalogue` або `topic=coffee` доступний без згоди й без cookie. Тільки поточні публікації із синтетичним підтвердженням профілю. `data` містить до п’яти записів `{id,name,published}` від найновішого. Другий варіант вимагає категорії coffee. Час UTC у форматі ISO.
- `POST /api/notifications/device` приймає закритий JSON без параметрів URL, з точним Origin та заголовком `X-Fynway-Device: v1`. Відповідь 200 містить `data.state` та `data.delivery`. `state.status` має одне зі значень `off`, `active`, `expired`, `revoked`. Тільки активний стан містить `topic,lang,expires`. Обидві відповіді мають `Cache-Control: no-store`. Коди відмови охоплюють 403 за перевіркою джерела, 415 за форматом, 422 за схемою, 429 за лімітом 45 запитів за хвилину та 503 у разі збою БД.

| Дія `action` | Обов’язкові додаткові поля | Наслідок |
|---|---|---|
| `subscribe` | `consent:true`, `topic`, `lang` | Єдина дія створення. Після явного дозволу на 30 діб. Повтор активної підписки з її cookie повертає той самий стан без подовження строку. |
| `status` | Немає | Поточний стан без запиту показу. |
| `preferences` | `topic`, `lang` | Зміна теми пересуває межу нових публікацій, добовий ліміт зберігається. |
| `check` | `lang` | Оновлює мову активної підписки. Єдина дія, яка може видати дозвіл на один показ. |
| `revoke` | `reason` зі значенням `user`, `permission` або `invalid` | Припиняє показ і очищає мову й тему. Повтор не відновлює підписку. |

Теми `catalogue` і `coffee`, мови `uk` і `en`. Без cookie всі дії крім підписки повертають `off`. Сервер не може перевірити системний діалог браузера. Лише клієнт з активною реєстрацією P16, локальною згодою та браузерним дозволом викликає системний показ. Перевірка у видимій вкладці кожні п’ять хвилин, також при поверненні та зміні налаштувань. Вкладки узгоджують дії через Web Locks. Сервер блокує рядок у транзакції, бере час PostgreSQL і резервує до однієї спроби на 24 години з 09:00 до 21:00 за Києвом, навіть якщо відповідь загублено. До показу допускається тільки новіша публікація за останню добу після вибору теми та попередньої спроби. Значення `delivery` за замовчуванням null. Дозвіл `{id,lang,expires}` чинний до 30 секунд у межах підписки. Сам текст загальний, локалізований на клієнті. Клік перевіряє публічність за UUID через GET без облікових даних, відкриває картку або `/explore`.

Міграція 013. Окремий випадковий ідентифікатор на 32 байти зберігається у cookie `fynway-notices`, HttpOnly, SameSite Strict, шлях `/api/notifications`, Secure для HTTPS, до 31 доби. У `notice_device` є лише його хеш, тема, мова, часові позначки та причина завершення. Локальний маркер у `localStorage` не є ключем доступу. Дані профілю, координати, пошукові запити, адреси доставки та історія повідомлень не збираються. Очищення на старті й щогодини в локальному режимі незалежно від прапорця. Після завершення строку перевірка припиняє показ, очищає мову й тему. Через 24 години від завершення або відкликання запис підлягає видаленню під час наступного очищення. Повторна явна згода до очищення того самого запису зберігає обмеження частоти. Після видалення даних браузера старий запис стане недоступним і спливе за своїм строком. [Запуск та відкат](../../README.md#p29--сповіщення-про-оновлення).

## P30

Опційна видача HTML і прев’ю з того самого Express, що й REST. API v1, ролі, P20, схеми БД та правила публікації збережені. Увімкнення можливе лише за виконання [умов запуску](../../README.md#p30--індексація-та-превю). Сервер за замовчуванням ставить `X-Robots-Tag: noindex`, зокрема для demo, кабінетів, пошуку, API, обраного, запитів із параметрами й адрес поза дозволеним хостом. Лише канонічна HTML-сторінка з підтвердженими даними та XML карти сайту отримують виняток. Закриті дані захищаються перевірками API незалежно від вказівок роботам.

| Запит за ввімкненого модуля | Відповідь |
|---|---|
| GET або HEAD `/places/:id`, `/places/:id/menu` | 200 для доступної картки чи меню. У HTML є title, description, canonical, Open Graph, назва та адреса з публічної версії, навігація без JavaScript. Невідомий, неперевірений, прихований заклад чи відсутнє меню дають 404 з переходом до каталогу або закладу. Без публікації немає її назви, картинки чи canonical. Відповідь REST для опублікованого закладу без меню лишається 200 з `kind=none`. |
| GET або HEAD `/share/:id/:revision.png`, `/share/:id/:revision-menu.png` | Перевірений PNG зі знаком Fynway, 512 × 512. Перевірка хоста, опублікованої версії та, для другого варіанта, доступності меню. Після заміни версії або відкликання старе посилання дає 404. |
| GET або HEAD `/sitemap.xml` | XML UTF-8. Абсолютні чисті адреси і `lastmod` з часу публікації у UTC. Якщо немає жодного доступного запису, відповідь 404. Понад 50 000 адрес дають 503 до впровадження поділу. |
| GET або HEAD `/robots.txt` | Оголошує адресу карти сайту для погодженого домену. Не перелічує приватні маршрути та не блокує читання вказівки noindex. |

Перевіряється режим каталогу `live` у транзакції тільки для читання. Використано `public_place`, час публікації не в майбутньому, перевірений профіль і відсутність синтетичних джерел для цієї ревізії. Для меню потрібні перевірка джерела, структуровані дані й хоча б одна позиція. Секретні посилання на джерела не вибираються. Адреса відвідувача, координати та параметри запиту не потрапляють у згенеровані посилання. Після публікації наступний запит читає актуальну версію. Збережена робоча чернетка на неї не впливає.

HTML має `Cache-Control: no-store`, `Vary: Accept-Language` і `Content-Language` зі значенням `uk` або `en`. Сервер обирає підтримувану мову, за відсутності збігу українську. Назви й адреси без перекладу залишаються в оригіналі. У браузері збережена мова Fynway має пріоритет. Одна адреса для обох мов, тому немає вигаданих hreflang. Для XML, robots.txt і графіки також встановлено no-store. На сторінки закладів, карту сайту й прев’ю діє спільне обмеження 240 запитів за хвилину з однієї IP-адреси, далі 429. Збій БД повертає 503 з `Retry-After: 60`. Після вимкнення повертається звичайна SPA-оболонка, а файли P30 й прев’ю недоступні.

## P31

Локальне розширення v1. Вмикається лише за `FYNWAY_CITIES=1` у demo без Sprint, на `127.0.0.1` з базою `fynway_demo*` і міграцією 014. Джерело назв і геометрії — `packages/contracts/src/cities.ts`. Ідентифікатори `zhytomyr` і `test-east` описують синтетичні зони. Обидві мають часову зону `Europe/Kyiv`, ціни в копійках UAH. Інші часові зони поки недоступні.

| Запит за ввімкненого P31 | Поведінка |
|---|---|
| GET `/api/cities` | `data[]` з полями `id`, `names.uk`, `names.en`, `zone`, `viewport.center`, `viewport.zoom`, `bounds`, `total` і спільним `meta.mode`. Рахуються лише публікації, зокрема можливий нуль. |
| POST `/api/places/search` | Потрібне поле `cityId`. Наприклад, `{"cityId":"test-east","page":1,"pageSize":7}`. Відсутнє або невідоме місто дає 422. У результатах є `cityId`. SQL відсіює інші міста до сортування й поділу на сторінки. |
| GET `/api/amenities?cityId=zhytomyr` | Якщо ввімкнено зручності, покриття рахується тільки для вибраного каталогу. Неправильне або відсутнє місто дає 422. |
| GET `/api/places/:id` та `/menu` | Місто в URL не потрібне. Адреси та ID незмінні. У картці є `cityId` за наявності прив’язки. Запис без прив’язки доступний за чинним прямим посиланням, у міському пошуку його немає. Знята публікація дає 404. |
| POST `/api/team/places`, PUT `/api/team/places/:id` | Поле `cityId` разом із `draft`, для PUT також `expectedVersion`. У списку й редакторі до підтвердження `cityId: null`. Після першого призначення місто закріплене. Перевіряються сесія, роль, CSRF і версія. Публікація повторно перевіряє прив’язку. Зняття з публікації доступне й без неї. |

Межі включають захід і південь, виключають схід і північ. Центр радіуса може бути поза зоною. Радіус обмежує лише записи вибраного міста. Геолокація не змінює місто й не потрапляє в URL. Для міста використовується `?city=test-east` у застосунку, `cityId` в API. Повторений, недоступний чи невідомий параметр міста в застосунку відкриває явний вибір без завантаження каталогу.

Для записів із адресою збіг нормалізованої оригінальної назви й адреси з іншою чернеткою або публікацією цього міста дає 422 `DUPLICATE`. Різні адреси або різні міста дозволені. Точка за межею дає 422 `RANGE`. Для першого підтвердження раніше опублікованого запису перевіряються обидві версії. Власник не може змінити місто через пропозицію. Форма нового закладу P15 приймає адресу лише в Житомирі. Прийнята пропозиція створює чернетку цього міста.

Після вимкнення зникають маршрут міст і додаткові поля. Звичайні запити пошуку та редактора мають попередню форму. Тестова зона не підмішується в каталог Житомира. Окрема таблиця `place_city` зберігає одну прив’язку на заклад. [Запуск і відкат](../../README.md#p31--вибір-міста).

## P32

Умовний тип `station-food` доступний лише на окремому локальному демонстраційному каталозі. Увімкнення потребує двох дій — встановлення набору через `pnpm db:counter-samples` та запуску з `FYNWAY_COUNTERS=1`. Потрібні demo, локальна БД `fynway_demo*` на 127.0.0.1, відсутність Sprint і окрема роль застосунку `fynway_app`. У звичайному MVP та live нових публікацій немає. Зовнішніх сервісів не додано.

| Поверхня | Поведінка |
|---|---|
| POST `/api/places/search` | Параметр `stationFood: true` лишає тільки точки харчування на АЗС до підрахунку й поділу на сторінки. За відсутності параметра всі допустимі точки беруть участь у звичайному пошуку. Коли P32 вимкнений, поле відхиляється з 422. Текстовий пошук розуміє «АЗС», «petrol station» та перевірену назву станції. Фільтри міста, категорії, меню, середнього чека, радіуса та роботи о 22:00 стосуються точки харчування. |
| Результати й GET `/api/places/:id` | Лише для цих записів додається `counter` з `kind: "station-food"` і необов’язковим `host`. У `host` доступні `name` типу Text, `nonstop` і `checkedAt` у UTC. Значення false не встановлює конкретного графіка станції. Ідентифікатор АЗС не є адресою закладу. На саму станцію немає окремої картки, меню чи прав через API. |
| GET `/api/places/:id/menu` | Наявний контракт. Для кавової точки `kind: "none"` без припущень про ціни окремих позицій. Меню пекарні до неї не переноситься. |
| Редактор і представники | У списку та картці команди є ознака `stationFood: true`. Вона доступна лише для читання. Чинні перевірки доступу, CSRF, версії та публікації зберігаються. Призначити АЗС, надіслати стан її публікації чи змінити її назву через тіло чернетки не можна. Права представника обмежені одним place_id згідно з P12. |

Допуск до локального набору виконує оператор лише для двох визначених прикладів. У кожного є свій код точки в межах станції, власний ID, точка карти, адреса, їжа або кава, окреме підтвердження профілю й графіка. Для повторної публікації перевірка профілю має бути не старша за 30 днів, потрібна категорія та щонайменше один інтервал роботи кухні. Джерела меню й чека потрібні за наявності відповідних даних. Відмова 422 для `stationFood` має код `DUPLICATE` для дубля нормалізованої назви та адреси, `RANGE` для зміни підтвердженої ідентичності або координат, `UNVERIFIED` для непідтвердженого профілю чи відсутності робочих годин. Один майданчик може мати різних операторів.

Якщо АЗС прихована, позначка перевірки відсутня, у майбутньому чи давніша за 720 годин, `host` не повертається. Зміна назви чи цілодобового режиму скидає перевірку. Власна публікація точки залишається окремою. Підтвердження даних АЗС не означає дозволу на в’їзд. Ціни пального та інші товари поза моделлю. [Запуск і відновлення](../../README.md#p32--їжа-на-азс).

## P33

Пропозиція для локальної перевірки. Потрібні міграція 015 та прапорець `FYNWAY_TRAILS=1`, режим demo, `PGHOST=127.0.0.1`, БД `fynway_demo*`, відсутність `FYNWAY_SPRINT_HOST`. Географія пілота — Житомир. При вимкненні відсутні HTML-позначка, елементи керування й кінцеві точки. Контракти каталогу, меню і прав на заклади не змінюються.

| Запит | Результат |
|---|---|
| GET `/api/trails` | `data` з опублікованими добірками й `meta.mode`. Для кожної повертаються `id, title, description, revision, checkedAt, stops`. Назва та опис мають поля uk/en. Упорядкований масив зберігає номери зупинок. Доступна зупинка має тільки `id, name, address, point, menu`. Меню буває current, stale або none. Недоступна зупинка дорівнює null. |
| GET `/api/team/trails` | Лише для команди. `data.options` містить доступні місця з відмітками публікації `stamp`. У `data.records` є ідентифікатор, версія, чернетка, стан `live` (draft, published, partial, withdrawn) та індикатор змін `pending`. |
| POST `/api/team/trails` | Ті самі дані й `savedId`. Потрібні сесія команди, належний Origin і X-CSRF-Token. JSON до 16 КіБ. Для всіх змін наявної добірки потрібні `id` та `expectedVersion`. |

`action: "create"` або `"save"` приймає `draft` з полями `theme` і `orderedPlaceIds`. У чернетці від 1 до 8 різних UUID. Тема pause, coffee або table задає двомовний текст без назв конкретних закладів. Чернетка не змінює показ гостям. Застарілі посилання лишаються видимими редактору як недоступні для виправлення. Публікувати дозволено лише добірку з 2–8 доступних зупинок.

`action: "publish"` потребує `reviewed: true` і `stamps` в точному порядку збереженої чернетки. Сервер блокує відповідні рядки закладів на час фінальної звірки та перевіряє їхні чинні публікації. Береться тільки `public_place` в межах міста з актуальним профілем без тимчасового закриття. За ввімкненого P31 також потрібне призначення Житомиру. Зберігаються посилання, ідентифікатори перевірених версій, час і редактор. Назви, меню й координати закладів не копіюються в таблицю добірок. `action: "unpublish"` прибирає публічну версію й залишає чернетку.

Помилки — 401 для гостя на маршруті команди, 403 для відмови в доступі, 404 для відсутньої добірки, 409 при конфлікті версій або стану, 422 для невалідної форми, дублікатів і недоступних зупинок. Існують загальні обмеження частоти запитів та заборона HTTP-кешування.

Усі гостьові відповіді звіряються з поточними публікаціями. Зміна версії або повторна публікація закладу прибирає його з чинного маршруту до нового погодження. Добірка з менш ніж двома чинними зупинками чи перевіркою старшою за 30 діб не видається. Для профілю закладу також діє межа 720 годин. Застаріле або непідтверджене меню показується із застереженням, жодних цін у маршруті немає. Клієнт повторює запит при відкритті, поверненні до вкладки та кожні 15 секунд у видимому списку. У разі помилки попередні дані очищаються. Відмітки відвідування живуть лише в пам’яті сторінки для відповідної публікації.

[Локальний запуск і відновлення](../../README.md#p33--гастромаршрути)

## P34

[Порівняння постачальників і межі перевірки](progress/P34.md). Локальна пропозиція для піших маршрутів у Житомирі. За замовчуванням немає HTTP-обробника чи кнопки, live і Sprint не підтримуються. Незалежно від P33. Діє після свідомого ввімкнення в [ізольованому середовищі](../../README.md#p34--піший-маршрут). Не додає полів до пошуку, картки, команди чи бази.

**Запит.** `POST /api/directions` з того самого Origin, JSON без параметрів URL. Жодних cookie з клієнта. Потрібні всі поля. Зайві поля відхиляються.

| Поле | Правило |
|---|---|
| origin | Об’єкт `{ lat, lng }` у межах Житомира. Вибір старту не запускає розрахунок. |
| destinationId, revisionId | UUID закладу та версії з його публічної картки. Сервер сам читає точку з public_place, враховує видимість і місто та звіряє стан ще раз після отримання результату. |
| mode | Єдиний дозволений режим `walk`. |
| consent | Лише `true` після натискання «Побудувати» під поясненням обробки координат. |

**Відповідь.** `data` містить destinationId, mode, geometry (GeoJSON LineString, від 2 до 10 000 пар довгота/широта), routeMeters, durationSeconds (число або null), provider, attribution, requestedAt (UTC). Усі відстані й тривалість цього результату походять із відповіді провайдера. Час запиту не є часом оновлення бази доріг. Немає прогнозу прибуття. Пошукове поле distanceMeters і фільтр за радіусом лишаються відстанню по прямій.

**Межі.** До 12 спроб за хвилину з однієї IP-адреси, до 3 одночасних на процес, загальна межа каталогу залишається чинною. Ліміт тіла Express 16 КіБ. Лише POST на фіксований loopback openrouteservice, без переспрямувань. Дві пари координат з радіусами прив’язки 100 м. Відповідь до 512 КіБ, початок і кінець перевіряються в межах 105 м, вершини не далі 40 км від закладу. Відмітка часу провайдера за наявності перевіряється з допуском 30 секунд. Тайм-аут сервера 6,5 с, браузера 10 с. Відключення гостя скасовує запит. Скасування не може відкликати вже надісланих даних. У Fynway немає постійного збереження відповіді, адреси старту чи журналу координат. Після зміни старту, приховування вкладки, виходу або 5 хвилин результат скидається.

| HTTP | Обробка |
|---|---|
| 400, 403, 413 | Некоректний запит, сторонній Origin або завелике тіло. |
| 404, 409 | Немає публічної точки або змінилася публікація. Картку слід відкрити знову. |
| 422 | VALIDATION, UNSUPPORTED_MODE, OUTSIDE_AREA чи NO_PATH. |
| 429 | Локальний поріг або відмова провайдера через квоту. |
| 503, 504 | Сервіс недоступний, відповідь непридатна або вичерпано час. |

Помилки не містять тіл відповідей постачальника. Пошук і зовнішня дія Google Maps залишаються доступними. Для маршрутної карти і вибору старту передбачено лише локальні тайли, без зовнішнього резервного завантаження. Текстова відстань, адреса й атрибуція доступні в разі відмови карти.

## F4 · Перелік кандидатів для Житомира

[Інструкція оператора](LIVE.md) · [Правила збору](DATA_COLLECTION.md)

Доступ лише у live для активної сесії команди. Діють ті самі правила Origin, CSRF, обмеження частоти та `Cache-Control: no-store`, що й для запису через `/api/team/places`. У demo маршрут відсутній.

- `GET /api/team/intake` без параметрів повертає `{ data: IntakeRow[] }`. Поля `id`, `name`, `address`, `website`, необов’язкове `map`, примітка `note` з ключами `uk` і `en`, ознака наявності координат `hasPoint`, ідентифікатор наявного запису `existingId` або null. Наявність точки не означає, що її перевірено. Відкриття переліку не створює карток.
- `POST /api/team/intake` приймає лише JSON `{ "id": "<ідентифікатор з переліку>" }`. Створює одну чернетку з серверних даних і записує дію в журнал. Повертає 201 і `{ data: { id } }` з ідентифікатором закладу. За збігу стабільного ID або нормалізованої назви й адреси робочої чи опублікованої версії повертає 200 з ID наявного закладу, не змінюючи його. Повторні запити до цього маршруту серіалізуються в транзакції.
- Невідомий ID, зайві поля або query повертають 400. Запис без сесії або без чинного захисту CSRF повертає відповідно 401 чи 403. Додавання джерел, збереження змін і публікація проходять через звичайний редактор. Для live координати перед публікацією мають бути в межах Житомира. Чернетки не входять до публічного пошуку.
