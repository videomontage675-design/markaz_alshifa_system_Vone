# Clean Architecture view: as built

| Item | Value |
|---|---|
| Describes | The code in `prototype/` on branch `export-scope`, 2026-12-14 |
| Kind | As-built review diagrams. Not part of the gated HLD/LLD set |
| Style | ADR-0001: Modular Monolith. The circles below map that style onto Clean Architecture layers |
| Companion files | [use-cases.md](use-cases.md) · [boundaries.md](boundaries.md) · [humble-objects.md](humble-objects.md) · [diagrams.mmd](diagrams.mmd) |

Markers used in every diagram:
- `⚠` an architectural issue you can see in the diagram.
- `✓` a boundary that holds.

## 1. The circles

The code has no use-case or adapter folders. The API's `modules/*.ts` play both roles: each function is a use case, and it also runs its own SQL.

```
CLEAN ARCHITECTURE: Markaz Al-Shifa (prototype/)
=================================================

┌────────────────────────────────────────────────────────────────────────────┐
│ FRAMEWORKS & DRIVERS                                                       │
│  api: hono (app.ts, http.ts), @hono/node-server (index.ts),                │
│       @vercel/functions (vercel.ts, notify.ts ⚠), pg (db/pg.ts),           │
│       @electric-sql/pglite (db/pglite.ts), exceljs (excel*.ts),            │
│       web-push (notify.ts)                                                 │
│  web: react, vite, service worker; IndexedDB (lib/store.ts)                │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ INTERFACE ADAPTERS                                                   │  │
│  │  Controllers: app.ts route handlers (57 routes) ⚠ some hold SQL      │  │
│  │               parseCommand (weeks.ts), http.ts validators            │  │
│  │  Presenters:  none as such. common.ts mapSubmission/toRecord build   │  │
│  │               DTOs; excel.ts builds .xlsx; web pages render          │  │
│  │  Gateways:    db/db.ts Queryable/Db interface ✓                      │  │
│  │               → db/pg.ts, db/pglite.ts                               │  │
│  │               web lib/api.ts (HTTP client), lib/sync.ts (offline)    │  │
│  │                                                                      │  │
│  │  ┌────────────────────────────────────────────────────────────────┐  │  │
│  │  │ APPLICATION BUSINESS RULES  (api/src/modules/)                 │  │  │
│  │  │  Use cases: submitWeek, requestEdit, decideEdit,               │  │  │
│  │  │    approveMonthly, approveSound, returnMonthly, remindBranch,  │  │  │
│  │  │    addStudent, updateStudent, transferStudent, reorderCircle,  │  │  │
│  │  │    commitRoster, parseWeekFile, bootstrap, dashboard,          │  │  │
│  │  │    insights, save{User,Branch,Teacher,Circle,Settings,Grades}  │  │  │
│  │  │  Input ports:  none ⚠ (app.ts calls the functions directly)    │  │  │
│  │  │  Output ports: none ⚠ (functions return DTOs or throw ApiError) │  │  │
│  │  │  Repositories: none ⚠ (raw SQL through Queryable, inline)      │  │  │
│  │  │                                                                │  │  │
│  │  │  ┌──────────────────────────────────────────────────────────┐  │  │  │
│  │  │  │ ENTERPRISE BUSINESS RULES  (packages/domain) ✓ pure      │  │  │  │
│  │  │  │  Rules: validateWeeklyEntry, compareProgress, frontier,  │  │  │  │
│  │  │  │    attendanceRate, dropoutStreak, weekRoster,            │  │  │  │
│  │  │  │    computeMonthly, resolvePeriod, monthlyConcerns        │  │  │  │
│  │  │  │  Value objects: Range, IsoDate, Unit, Direction,         │  │  │  │
│  │  │  │    WeeklyEntry, StoredRecord, Period                     │  │  │  │
│  │  │  │  Reference data: quran (surahs), juz, calendar           │  │  │  │
│  │  │  │  Also here: contracts.ts DTOs ⚠ cycle; messages.ts text ⚠│  │  │  │
│  │  │  └──────────────────────────────────────────────────────────┘  │  │  │
│  │  └────────────────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
        Package arrows all point inward: web → domain ← api ✓
        Inside api, use cases also depend outward on http.ts (hono) ⚠
```

```mermaid
graph TD
    subgraph FW["Frameworks & drivers"]
        hono["hono · node-server · vercel"]
        drivers["pg · pglite · exceljs · web-push"]
        react["react · vite · IndexedDB"]
    end
    subgraph AD["Interface adapters"]
        routes["app.ts routes"]
        httpx["http.ts errors + validators"]
        dbi["db/db.ts Queryable ✓"]
        webio["web lib/api.ts · lib/sync.ts"]
    end
    subgraph UC["Application rules"]
        modules["api/src/modules/*<br/>(rules + SQL together ⚠)"]
        webmodel["web lib/* pure model"]
    end
    subgraph EN["Enterprise rules"]
        domain["packages/domain ✓ pure"]
    end
    hono --> routes
    routes --> modules
    modules --> domain
    modules --> dbi
    modules -. "⚠ outward" .-> httpx
    httpx --> hono
    drivers --> dbi
    react --> webio
    webio --> webmodel
    webmodel --> domain

    style EN fill:#2d6a4f,color:#fff
    style UC fill:#40916c,color:#fff
    style AD fill:#74c69d,color:#000
    style FW fill:#b7e4c7,color:#000
```

## 2. Component graph and stability

**Package level** (all arrows inward ✓):

```
   web (I=1.00) ───▶ domain (I=0.00) ◀─── api (I=1.00)
```

**API modules.** Arrows mean "imports".

```
   index / vercel / scripts            (I=1.00, entry points)
        │
        ▼
      app.ts ──────────────────────────────────────────────┐  (I=0.88, wires 13 modules)
        │                                                  │
        ▼                                                  ▼
  admin  edit-requests  excel  insights  registry  reports  roster  students  weeks
  (I 0.63–0.88: feature modules, volatile ✓)
        │            │              │                │
        │   edit-requests ─▶ weeks  excel ─▶ weeks, students   roster ─▶ students
        ▼
   common (0.29) ─▶ notify (0.33)
        │
        ▼
   http (0.17) ⚠ hono    auth (0.13) ⚠ type-only users    db (0.00) ✓ interface
        │
        ▼
   @alshifa/domain
```

**Stability** (I: 0 = stable, 1 = volatile; the bar fills with stability):

```
  api/db             I=0.00  ████████████  stable abstraction ✓
  api/auth           I=0.13  ██████████░░  ⚠ Zone of Pain (D=0.74)
  api/http           I=0.17  ██████████░░  ⚠ Zone of Pain (D=0.77), imports hono
  api/common         I=0.29  ████████░░░░
  api/notify         I=0.33  ████████░░░░
  api/weeks          I=0.67  ████░░░░░░░░
  api/reports        I=0.75  ███░░░░░░░░░
  api/excel          I=0.88  █░░░░░░░░░░░  most-changed API module (7 of 25 commits)
  api/app            I=0.88  █░░░░░░░░░░░
  api/index          I=1.00  ░░░░░░░░░░░░  composition root ✓

  domain/calendar    I=0.00  ████████████  stable reference data (harmless)
  domain/messages    I=0.00  ████████████  ⚠ stable but changes often (6 of 25 commits)
  domain/memorization I=0.11 ███████████░
  domain/week-flow   I=0.63  ████░░░░░░░░  ⚠ in cycle with contracts
  domain/contracts   I=0.80  ██░░░░░░░░░░  ⚠ A=1.00 → Zone of Uselessness (from the cycle)

  web/lib            I=0.33  ████████░░░░  ⚠ in cycle with components
  web/components     I=0.40  ███████░░░░░
  web/pages          I=0.75  ███░░░░░░░░░
```

**Cycles:**

```
  ⚠ domain:  contracts ─▶ week-flow ─▶ contracts     (EditField declared in contracts)
             contracts ─▶ index ─▶ contracts          (Role declared in the index barrel)
             contracts ─▶ monthly ─▶ week-flow ─▶ contracts
  ⚠ web:     lib/sections.ts ─▶ components/Icon ─▶ … ─▶ lib   (type IconName)
```

## 3. Data model as built

Taken from `prototype/apps/api/src/db/migrations/0001–0007`. Each colour band in the LLD ERDs is one module's tables. ⚠ marks a table that a module other than its owner writes to.

```mermaid
erDiagram
    branches ||--o{ teachers : employs
    branches ||--o{ circles : hosts
    branches ||--o{ supervisor_branches : "supervised via"
    users ||--o{ supervisor_branches : supervises
    users ||--o{ sessions : "logs in"
    teachers ||--o{ circles : teaches
    circles ||--o{ students : enrols
    students ||--o{ student_transfers : moves
    circles ||--o{ student_transfers : "from / to"
    circles ||--o{ week_submissions : "uploads weekly"
    users ||--o{ week_submissions : submits
    week_submissions ||--o{ weekly_records : contains
    students ||--o{ weekly_records : "recorded in"
    grade_scale ||--o{ weekly_records : grades
    week_submissions ||--o{ processed_commands : "deduplicated by"
    week_submissions ||--o{ week_edit_requests : "edit asked"
    circles ||--o{ monthly_reports : "summarised monthly"
    users ||--o{ notifications : receives
    users ||--o{ push_subscriptions : "subscribes"
    users ||--o{ audit_log : "acts in"
```

| Table | Owner (by ADR-0001's intent) | Also written by ⚠ |
|---|---|---|
| `week_submissions` | weeks | reports.ts:287 (lock on approval), edit-requests.ts:81 (unlock) |
| `monthly_reports` | reports | weeks.ts:179 (returned → draft) |
| `students` | students | weeks.ts:261 (dropout status), roster.ts:30 |
| `notifications` | notify | app.ts:280 (mark read) |

## 4. Stability chart

```mermaid
graph LR
    subgraph IDEAL_SA["Stable + abstract (ideal)"]
        db["api/db"]
    end
    subgraph IDEAL_UC["Volatile + concrete (ideal)"]
        app["api/app"]
        feat["admin · reports · excel · weeks · edit-requests · insights · roster"]
        pages["web/pages"]
    end
    subgraph PAIN["⚠ Stable + concrete (Zone of Pain)"]
        http["api/http (hono)"]
        auth["api/auth (AuthUser type)"]
        msgs["domain/messages (changes often)"]
        ref["domain/calendar · names · quran (harmless: reference data)"]
    end
    subgraph USELESS["⚠ Abstract + volatile (Zone of Uselessness)"]
        contracts["domain/contracts (symptom of cycle)"]
    end
    style PAIN fill:#FDECEA,stroke:#B42318
    style USELESS fill:#FEF6E7,stroke:#B45309
    style IDEAL_SA fill:#E6F4F1,stroke:#0F766E
    style IDEAL_UC fill:#E6F4F1,stroke:#0F766E
```

## 5. Issues these diagrams show

| # | Issue | Where | Seen in |
|---|---|---|---|
| 1 | Modules write to other modules' tables, against ADR-0001's constraint | table in §3 | §3 |
| 2 | Use cases throw HTTP errors, so they depend outward on hono | modules → http.ts | §1, §2 |
| 3 | No ports or repositories: rules and SQL in one function | modules/*.ts | §1 |
| 4 | Cycle in the domain package | contracts.ts:8, week-flow.ts:3 | §2 |
| 5 | Cycle in web | lib/sections.ts:3 | §2 |
| 6 | Message text is stable but changes often | domain/messages.ts | §2, §4 |
| 7 | Platform access inside a module | notify.ts:45-84 | §1 |
