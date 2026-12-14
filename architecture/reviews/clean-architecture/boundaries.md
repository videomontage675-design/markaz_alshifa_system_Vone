# Architectural boundaries: as built

[← overview](overview.md) · Branch `export-scope`, 2026-12-14

```
ARCHITECTURAL BOUNDARIES
========================

[Outer]                                  [Inner]

Phone / browser (web) ══════════════╗
                                    ║ B1: web ↔ api (network, offline-capable)  ✓ full
api routes (app.ts) ════════════════╝   Crossed via: HTTP JSON, WeekCommand idempotency key
                                        Data type: DTOs in domain/contracts.ts (plain data ✓)

app.ts route handlers ══════════════╗
                                    ║ B2: controllers ↔ use cases               ⚠ partial
modules/*.ts functions ═════════════╝   Crossed via: direct function import (no input port)
                                        Data in:  WeekCommand, AuthUser, Db, raw body (some)
                                        Data out: DTOs ✓ · errors: ApiError with HTTP status ⚠

modules/*.ts ═══════════════════════╗
                                    ║ B3: use cases ↔ persistence               ⚠ partial
db/pg.ts · db/pglite.ts ════════════╝   Crossed via: Queryable / Db interface (db/db.ts) ✓
                                        Data type: SQL text + rows ⚠ (no repository, no mapper
                                        apart from common.ts toRecord / mapSubmission)

modules/*.ts ═══════════════════════╗
                                    ║ B4: use cases ↔ domain rules              ✓ full
packages/domain ════════════════════╝   Crossed via: pure function calls
                                        Data type: Range, WeeklyEntry, StoredRecord (plain data ✓)

module A ═══════════════════════════╗
                                    ║ B5: module ↔ module (ADR-0001)            ⚠ broken
module B ═══════════════════════════╝   Intended: function calls only, own tables only
                                        Actual:   direct writes to other modules' tables (4 places)

modules/notify.ts ══════════════════╗
                                    ║ B6: app ↔ push / platform                 ⚠ leaky
web-push · @vercel/functions ═══════╝   Crossed via: direct import + process.env inside the module
```

```mermaid
graph LR
    subgraph Device["Device (offline-capable)"]
        web["web app<br/>lib/sync.ts · IndexedDB"]
    end
    subgraph Server["API process"]
        routes["app.ts routes"]
        mods["modules/*"]
        dbi[["Queryable / Db"]]
        notify["notify.ts"]
    end
    domain(("@alshifa/domain"))
    pg[("Postgres<br/>pg | pglite")]
    push["web-push · Vercel"]

    web == "B1 ✓ JSON DTOs" ==> routes
    routes -- "B2 ⚠ direct call, HTTP errors" --> mods
    mods -- "B3 ✓ interface, ⚠ raw SQL" --> dbi
    dbi --> pg
    mods -- "B4 ✓ pure calls" --> domain
    web -- "B4 ✓ same rules on phone" --> domain
    mods -- "B5 ⚠ cross-module writes" --> mods
    notify -- "B6 ⚠ env + SDK inside module" --> push
```

## Each boundary

| # | Boundary | Type | Holds? | Documented in | Fix if it fails |
|---|---|---|---|---|---|
| B1 | web ↔ api | Full (network, own deploys) | ✓ Only plain DTOs cross. Week upload is one idempotent command | ADR-0003, ADR-0013, contracts.ts | — |
| B2 | routes ↔ modules | Partial (same process, no interface) | ⚠ Most routes are thin. Login, branch scope, week names and push routes hold SQL. Modules throw HTTP-status errors | — | Domain error types mapped in `app.onError`. Move the inline SQL into modules |
| B3 | modules ↔ database | Partial (driver interface only) | ✓ Two drivers are swappable. ⚠ SQL is spread through the rules | db/db.ts comment, ADR-0004/0005 | A small repo per module (only if rule churn makes testing hard) |
| B4 | modules / web ↔ domain | Full (separate package) | ✓ The same rules run on the phone and the server | ADR-0001, ADR-0013 | Break the `contracts` cycle (move `EditField`, `Role`) |
| B5 | module ↔ module | Intended full (ADR-0001), actually none | ⚠ 4 cross-module writes, many cross-module reads | ADR-0001 "Consequences" | Owner-only writes through functions, plus a CI grep |
| B6 | notify ↔ push platform | None | ⚠ | — | Inject push settings and `waitUntil` from config / main |

**Is each boundary the right type?** At 7 users and one technical owner, B2 and B3 as partial boundaries is a reasonable trade (ADR-0001, ASR-14). B5 is the one that matters, because ADR-0001 already accepts it as a design constraint.
