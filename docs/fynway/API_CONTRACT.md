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
