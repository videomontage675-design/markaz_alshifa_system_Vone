# Humble Object pattern: as built

[← overview](overview.md) · Branch `export-scope`, 2026-12-14

The code has no classes named "Presenter". It does split testable logic from thin rendering in three places, and misses the split in two.

## 1. Web screens ✓ split held

```
TESTABLE SIDE                          HUMBLE SIDE
(apps/web/src/lib/*.ts, pure)          (apps/web/src/pages/*.tsx, React)
─────────────────────────────          ──────────────────────────────────
stats.ts    buildModel, measures,      Stats.tsx, ManagerReports.tsx
            scopeFacts, periodTitle      → read Model, render bars/tiles
insights.ts attention items, arCount   ManagerHome.tsx, Supervisor.tsx
entry.ts    week entry state + checks  WeekEntry.tsx
tasks.ts    what to do now             Home.tsx
sections.ts home sections              Home.tsx

✓ 63 unit tests (lib/*.test.ts)        ✗ no tests (none needed if kept thin)
✓ no React, no fetch                   ✓ only layout and event wiring
⚠ lib/sections.ts imports a type from components/Icon (cycle)
⚠ lib/ also holds stateful hooks (sync, useFetch, useInsights): not pure
```

## 2. Weekly rules shared by phone and server ✓ split held

```
TESTABLE SIDE                          HUMBLE SIDE
(packages/domain, pure)                (callers)
─────────────────────────────          ──────────────────────────────────
validateWeeklyEntry, weekRoster,       web lib/entry.ts → WeekEntry.tsx
compareProgress, dropoutStreak,        api modules/weeks.ts (+ SQL)
computeMonthly, resolvePeriod          api modules/reports.ts (+ SQL)

✓ 80 unit tests, no mocks needed       ⚠ API side is not humble: see §4
```

## 3. Database driver ✓ split held

```
TESTABLE SIDE                          HUMBLE SIDE
(code that uses Queryable)             (db/pg.ts, db/pglite.ts)
─────────────────────────────          ──────────────────────────────────
every module                           → pass SQL to the driver, nothing else

✓ tests use pglite in-process          ✓ adapters a few lines long
```

## 4. API use cases ⚠ split missing

```
SHOULD BE TESTABLE                     IS ACTUALLY
─────────────────────────────          ──────────────────────────────────
submitWeek: R12, R15, R16, R21,        one function: rules + SQL + HTTP errors
  idempotency, dropout status            + notify + push
approveOne: month over, no open
  edits, lock the month                 tested only through HTTP + pglite
decideEdit: R20 unlock                  (week-lock.test.ts, workflow.test.ts)

✗ no unit test without a database      ✗ status codes chosen inside the rule
```

**Fix, only if these rules keep changing:** pull the decision part of each one into a pure function in `packages/domain`. Example: `decideWeekUpload(state) → { action: "reject", code } | { action: "replace" | "create", lock: true, reopenMonth: boolean }`. Leave the SQL in the module as the humble shell. This is the same pattern as `weekRoster` and `computeMonthly`, which already work this way.

## 5. Response shaping ⚠ partial

```
TESTABLE SIDE                          HUMBLE SIDE
─────────────────────────────          ──────────────────────────────────
common.ts mapSubmission, toRecord      app.ts → c.json(dto)
  (row → DTO; no own tests)
excel-style.ts officialSheet           excel.ts → buffer → file()
  (layout rules; not split from
   exceljs calls)

⚠ the DTO mappers sit with the SQL helpers, so they change with the queries
```
