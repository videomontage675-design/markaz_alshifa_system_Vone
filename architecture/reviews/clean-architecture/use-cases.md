# Use case flows: as built

[← overview](overview.md) · Branch `export-scope`, 2026-12-14

This file draws the four use cases that carry the system's key rules in full. The other 53 routes are listed in §5, by module. Each flow shows:
- **what exists**: the layer each step sits in;
- **⚠** where a Clean Architecture boundary is missing.

## 1. Upload a week (`PUT /weeks`): the supervisor submits a circle's week

Rules: ADR-0003 idempotency · R12 replace · R15 no empty cell · R16 lock on upload · R21 a returned month goes back to draft · R11 dropout alert.

```
HTTP PUT /weeks  {idempotencyKey, circleId, weekStart, meetingDays, records[]}
    │
    ▼
app.ts route                                   [adapter: controller]
    │ parseCommand(body)  weeks.ts:22          ← translates JSON → WeekCommand ✓
    ▼
submitWeek(db, user, cmd, {source, now})       [use case] weeks.ts:97
    │   ⚠ no input-port interface: app.ts imports the function directly
    │
    ├─ role check: user.role !== "supervisor" → forbidden()     ⚠ throws an HTTP error
    │
    ├─ db.tx(q => …)                                 Db interface ✓  db/db.ts
    │   ├─ circleInScope, lockCircle                 common.ts (SQL)
    │   ├─ processed_commands seen? → return old     ADR-0003 idempotency
    │   ├─ openSubmission()                          rules + SQL mixed ⚠
    │   │     isSaturday, currentWeekStart  ─────────▶ domain/calendar, time ✓
    │   │     isMonthApproved, locked? → weekError → ApiError(409) ⚠
    │   ├─ load students (SQL) → weekRoster() ───────▶ domain/week-flow ✓
    │   ├─ validateWeeklyEntry() per record ─────────▶ domain/weekly ✓ (same rules as phone)
    │   ├─ delete + insert weekly_records             own tables ✓
    │   ├─ insert/update week_submissions, lock        own tables ✓
    │   ├─ update monthly_reports → 'draft'            ⚠ writes the reports module's table
    │   ├─ notify(managers)                            notify.ts → notifications
    │   └─ checkDropouts → dropoutStreak() ──────────▶ domain/attendance ✓
    │         update students.status                   ⚠ writes the students module's table
    │
    ├─ deliverPushLater(pushes)                    notify.ts → web-push / @vercel ⚠
    │
    └─ return WeekResult (DTO)                     ⚠ no output port / presenter
          │
          ▼
app.ts: c.json(result)                         [framework]
```

```mermaid
sequenceDiagram
    participant HTTP as PUT /weeks
    participant R as app.ts route
    participant UC as submitWeek (weeks.ts)
    participant Q as Queryable (tx)
    participant D as @alshifa/domain
    participant N as notify.ts
    HTTP->>R: JSON body
    R->>R: parseCommand(body)
    R->>UC: submitWeek(db, user, cmd)
    UC->>Q: lockCircle, processed_commands?
    alt duplicate key
        Q-->>UC: earlier submission
        UC-->>R: {duplicate: true}
    end
    UC->>D: isSaturday / currentWeekStart
    UC->>Q: locked? month approved?
    UC->>Q: students of circle
    UC->>D: weekRoster(), validateWeeklyEntry()
    alt any issue
        UC-->>R: throw invalid(details) ⚠ HTTP error
    end
    UC->>Q: replace weekly_records, lock submission
    UC->>Q: ⚠ update monthly_reports (reports' table)
    UC->>N: notify(managers)
    UC->>D: dropoutStreak()
    UC->>Q: ⚠ update students.status (students' table)
    UC->>N: deliverPushLater
    UC-->>R: WeekResult
    R-->>HTTP: 200 JSON
```

## 2. Edit request on a locked week (`POST …/edit-request` → `POST /edit-requests/:id/decide`)

Rule: R20. The supervisor asks to correct a locked week, the manager decides, and approval unlocks the week.

```
Supervisor: POST /weeks/:c/:w/edit-request {fields[], note}
    ▼
app.ts → requestEdit(db, user, c, w, body)       [use case] edit-requests.ts
    ├─ circleInScope, isMonthApproved?            common.ts
    ├─ loadSubmission (weeks.ts)                  reads weeks' data (via a function ✓)
    ├─ validate fields ∈ EDIT_FIELDS ─────────────▶ domain/week-flow ✓
    ├─ insert week_edit_requests                  own table ✓
    └─ notify(managers) → push

Manager: POST /edit-requests/:id/decide {approve | reject}
    ▼
app.ts → decideEdit(db, user, id, body)          [use case] edit-requests.ts
    ├─ requireRole manager                        ⚠ HTTP error from http.ts
    ├─ update week_edit_requests                  own table ✓
    ├─ approve → update week_submissions locked_at = null
    │                                             ⚠ writes the weeks module's table (edit-requests.ts:81)
    └─ notify(supervisor) → push
          ▼
   The supervisor re-uploads → flow §1 (R12 replace, then R16 lock again)
```

## 3. Approve a monthly report (`POST /monthly/:c/:m/approve`)

Rules: R21 · ق-11. Only after the month ends, never while an edit request is open, and approval locks every week of the month.

```
HTTP POST /monthly/:circleId/:month/approve
    ▼
app.ts → approveMonthly(…)                     [use case] reports.ts
    ▼
approveOne(db, user, c, m, now, hooks)         reports.ts:257
    ├─ requireRole(user, "manager")             ⚠ HTTP error
    ├─ isMonthOver(month, now) ────────────────▶ domain/time ✓  → else conflict() ⚠
    ├─ db.tx:
    │   ├─ circleInScope, lockCircle
    │   ├─ monthly_reports.status == approved?  → conflict
    │   ├─ week_submissions in month, any edit open?   ⚠ reads weeks' tables directly
    │   ├─ computeMonthly(q, circle, month) ───▶ domain/monthly ✓ (snapshot)
    │   ├─ upsert monthly_reports (snapshot)    own table ✓
    │   ├─ update week_submissions locked_at    ⚠ writes weeks' table (reports.ts:287)
    │   └─ insert audit_log
    └─ after-hook: notify(supervisors) → push
          ▼
   return MonthlyDTO → c.json
```

`approveSound` (bulk approve, up to 20) runs the same `approveOne` per report, with a `before` hook that rejects any report whose `monthlyConcerns()` (domain/insights) has changed since the manager saw it.

## 4. Excel import (`POST /weeks/:c/:w/import`): two-phase upload

ق-04: check and preview first. Submit only with `final=1`.

```
multipart upload (≤ 2 MB, bodyLimit)
    ▼
app.ts route                         ⚠ role check inline in the route
    ├─ upload(c) → {data, fields}
    ├─ parseWeekFile(db, user, c, w, data, confirmed, now)   excel.ts
    │     ├─ exceljs reads the workbook            [framework]
    │     ├─ map rows → WeeklyEntry, legacy parse ─▶ domain/legacy ✓
    │     ├─ openSubmission (weeks.ts)             same guards as flow §1
    │     ├─ findDuplicate (students.ts)
    │     └─ → {preview, command}
    ├─ final != "1" → return preview
    └─ final == "1" → submitWeek(…, {source: "excel"})   → flow §1 ✓ one write path
```

One good property here: the app and Excel both end in the same `submitWeek`, so the rules can't drift between the two (ASR-05).

## 5. All routes by use-case module

| Module | Routes → function | Notes |
|---|---|---|
| auth (in app.ts) | `POST /auth/login`, `/auth/logout`, `GET /me` | ⚠ login SQL + audit inline in app.ts:94 |
| registry | `GET /sync/bootstrap` → `bootstrap` | offline data scoped to the user (ADR-0003/0006) |
| (app.ts) | `GET /branches/:id` | ⚠ scope check + SQL inline |
| weeks | `PUT /weeks`, `GET /weeks/:c/:w` | ⚠ GET builds a name lookup with SQL in app.ts |
| excel | `template.xlsx`, `import`, `export.xlsx`, `POST /export/table`, monthly `export.xlsx`, roster `template.xlsx`/`preview` | largest and most-changed module |
| edit-requests | `POST …/edit-request`, `GET /edit-requests`, `POST /edit-requests/:id/decide` | flow §2 |
| students | `POST /students`, `PATCH /students/:id`, `POST …/transfer`, `PUT /circles/:id/order`, `GET /circles/directory` | |
| insights | `GET /students/:id/history`, `GET /insights` | |
| reports | `GET /dashboard`, `POST /reminders`, `/monthly/*` (6 routes), `/reports/supporters` (2) | flow §3 |
| roster | `POST /admin/roster/:c/commit` | |
| notify (in app.ts) | `GET /notifications`, `POST /notifications/read`, `/push/key`, `/push/subscribe`, `/push/unsubscribe` | ⚠ SQL + validation inline in app.ts |
| admin | `/admin/users`, `/branches`, `/teachers`, `/circles`, `/settings`, `/grades` (11 routes) | |
