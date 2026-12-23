# Halaqat Tracker · Al-Shifa Center for Quran Teaching

An offline-first web app for tracking attendance, memorization (*hifz*) and review (*muraja'a*) in the Quran study circles (*halaqat*) of the Al-Shifa Center for Teaching the Holy Quran and its Sciences (Jabal Habashi, Taiz).

Teachers record each day's attendance and recitation. Branch supervisors enter or upload each circle's week from their Android phone, even with no connection. Management sees every branch's numbers at any time. The monthly report and the donor report are derived from the recorded data, with no extra data entry.

| | |
|---|---|
| **Version** | 2, a restructure of version 1 for extensibility ([ADR-0017](markaz_alshifa_system_v2_clean/docs/ADR-0017-extension-points.md)) |
| **Code** | [`markaz_alshifa_system_v2_clean/`](markaz_alshifa_system_v2_clean/) |
| **Status** | Running on fictional data. No real users yet (see [Project status](#project-status)) |
| **Interface language** | Arabic, right-to-left |
| **Data in this repository** | **Fictional only.** No real student or family data is ever stored here |

---

## Contents

- [Why this project exists](#why-this-project-exists)
- [What it does](#what-it-does)
- [Project status](#project-status)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Repository layout](#repository-layout)
- [Architecture](#architecture)
- [Domain rules](#domain-rules)
- [API overview](#api-overview)
- [Database and migrations](#database-and-migrations)
- [Testing and CI](#testing-and-ci)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)
- [Documentation map](#documentation-map)
- [Contributing](#contributing)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [License](#license)

---

## Why this project exists

The center runs **8 branches** and about **50 study circles**, with **5 supervisors**, about **53 teachers** and at least **1,500 students**. Before this system, student attendance and progress were written in paper notebooks and WhatsApp groups. Supervisors sent them to management once a month, each in their own format. There was no student ID, counts disagreed between sources, compiling the monthly report took one to three hours per branch, and answering a donor's question could take a day.

The approved requirements set four goals:

| Goal | Before | Target |
|---|---|---|
| Know attendance without asking anyone | Arrives monthly over WhatsApp | Every circle in the pilot branch recorded weekly |
| Monthly report in an hour | 1 to 3 hours per branch | The center's monthly report ready in an hour or less |
| One correct number | No student ID, conflicting counts | Every student recorded once, with a unique ID |
| Used without reminders | Reporting the old way | On-time upload 9 weeks out of 10, without reminders |

And a set of hard constraints that shaped every design decision:

- Data entry must work **offline for up to 7 days** on an Android 9+ phone, then sync automatically with **no duplicates**.
- Uploading a circle's week must cost **no more than a few hundred kilobytes**.
- A circle of **20 students in 3 minutes or less**, by picking from lists rather than typing.
- Learnable in **one training session of at most two hours**.
- Setup under **$500**, running cost **$20 to $50 a month**.
- Run and maintained by **one technical person**.

---

## What it does

Four roles, one app. Each role gets its own home screen and navigation. Roles are data, not code: the admin can adjust a role's permissions or grant one user an extra permission without a code change ([ADR-0017](markaz_alshifa_system_v2_clean/docs/ADR-0017-extension-points.md)).

### Teacher (circle level, phone)

- **Daily, not weekly.** The teacher's screens show the day and the date only.
- Records each day's **attendance** and **recitation** (new memorization or review) for the students of their own circles.
- Sees their students and each student's **memorization path**.

### Supervisor (5 users, Android phone)

- **Weekly entry, one card per student**, in notebook order: absence days, excused days, memorization (surah and ayah range), review, and grade. The surah is prefilled from the last recitation; "whole surah" fills the range in one tap.
- **Works offline.** Every change is saved on the phone at once (IndexedDB). The finished week waits in an outbox and is sent when the connection returns.
- **"Is this right?" summary** before upload: who was absent, who did not progress, who did not review.
- **Upload locks the week.** After upload the sheet is view and print only. To fix a mistake, the supervisor sends an **edit request** that states what is wrong; the director approves or refuses it.
- **Excel as an alternative:** download a prefilled weekly template, fill it on any device, upload it. The file is validated and its summary shown before anything is saved.
- Add, transfer and change the status of students; see dropouts with their guardian's phone.
- Writes **announcements** to the people in their branches.

### Director (1 user, computer or phone)

- **Home screen built around decisions:** what is waiting for her decision first (monthly reports, edit requests), then the state of the center in a few numbers, then the sections.
- **Statistics** written as a sentence before the numbers ("Average attendance in November was 94%, after 95% in October…"), filtered by who and which period.
- **Students:** search, plus ready-made lists (dropouts, at risk of dropping out, not progressing, not reviewing, frequently absent, weak grades, top students).
- **Upload tracking** per branch for any week, with a one-tap reminder to the supervisor.
- **Branch go-live:** she sets and changes the week each branch starts in the system and when its report becomes the official one.
- **Monthly reports** are derived automatically. She approves or returns each with a note, and can approve all sound reports in one step.
- **Donor report:** aggregate numbers only, no names and no photos, for any range of months and branches.
- **Announcements** (circulars, directions, warnings) to roles, branches, people or everyone, with read receipts and no replies.

### System admin (1 user, computer)

- **"System readiness" card** that lists what the setup is missing (a branch with no supervisor, a circle with no students…) and opens the place to fix it.
- Branches, circles, teachers, accounts and **roles with their permissions**.
- **Settings without code:** dropout threshold (weeks), weekly upload day and hour, default memorization direction, grading scale (excellent, very good, good, acceptable), daily recitation types, and whether users can change their own passwords.
- **Initial rosters:** upload each circle's student list from Excel. Duplicate names in a branch are flagged and not created until confirmed; free text that cannot be parsed is shown for a human to choose, never guessed.

**Notifications** stay inside the system: an in-app inbox for every upload, edit request, dropout and announcement, plus Web Push to the phone when the browser allows. There is no email or SMS service for now.

Out of scope, by decision: photos and media, salaries and expenses, sponsorship, other programs, accounts for parents, website updates, family data, remote teaching, WhatsApp notifications and the education-office report.

---

## Project status

| Milestone | Content | State |
|---|---|---|
| M0 Foundation | Data model, migrations, fictional seed data, server with authentication and scoped access, Arabic PWA shell, shared rules package, CI | Done |
| M1 The week | Weekly entry, instant validation, pre-upload summary, upload, offline outbox, upload notification | Done |
| M2 Follow-up | Branch dashboards, dropout alerts, adding and transferring students | Done |
| M3 Reports | Derived monthly report with approval and return, donor report, PDF and Excel export | Done |
| M4 Excel and setup | Weekly Excel template round trip, initial roster upload with duplicate detection, setup and settings screens | Done |
| Version 2 | Restructure into modules with ports; roles and permissions as data; notification channels; position units; branch go-live; announcements; teacher role with daily attendance and recitation; new admin screens | Done |
| M5 Readiness | Encrypted daily backup, restore and migration drill, performance tuning, demo script | **Partly.** A manual backup and one restore drill passed on 15 Dec 2026; the automated daily backup is not set up |

399 automated tests pass in 38 files, plus browser tests for every role.

Before any real data goes in:

1. **Automated daily backup and a restore drill (M5).** The free Supabase plan has no automatic backup, so this is a hard prerequisite.
2. **A verification session** with one supervisor and the director. The questions and measures are written in [user-verification-session.md](markaz_alshifa_system_v2_clean/docs/feedback/user-verification-session.md); the session has not taken place yet.
3. **A pilot** in one branch, then measuring the four goals, then rollout to the other branches. The director sets each branch's start week in the system.

Assumptions currently in the code, waiting for the director's decision:

| Assumption | Where |
|---|---|
| Memorization progress in the donor report counts **completed juz'** (a conservative measure) | [packages/domain/src/juz.ts](markaz_alshifa_system_v2_clean/packages/domain/src/juz.ts) |
| An attendance drop of **10 points or more** raises an alert (default; the admin changes it in Settings, `drop_alert`) | [packages/domain/src/period.ts](markaz_alshifa_system_v2_clean/packages/domain/src/period.ts) (`DEFAULT_TIME_SETTINGS`) |
| Attendance **below 75%** is shown as a warning (default; the admin changes it in Settings, `low_attendance`) | [packages/domain/src/period.ts](markaz_alshifa_system_v2_clean/packages/domain/src/period.ts) (`DEFAULT_TIME_SETTINGS`) |
| "Good or better" is the upper half of the grading scale | [apps/web/src/lib/stats.ts](markaz_alshifa_system_v2_clean/apps/web/src/lib/stats.ts) |

Editing a week that belongs to an already approved month is deferred; the server refuses it for now.

---

## Quick start

Run the whole system on your machine with no accounts and no cloud services. The server uses [PGlite](https://pglite.dev) (PostgreSQL compiled to WebAssembly) in a local folder when no database URL is set.

### Prerequisites

- **Node.js 20 or newer** (CI uses Node 22).
- npm (comes with Node).
- A modern browser. Chrome is the target for Android phones.

### Install, test, seed, run

```bash
git clone https://github.com/videomontage675-design/markaz_alshifa_system_Vone.git
cd markaz_alshifa_system_Vone/markaz_alshifa_system_v2_clean

npm install
npm test            # all rule, server and UI-logic tests
npm run db:seed     # fictional data into a local PGlite database (apps/api/.data)
```

Then, in two terminals:

```bash
npm run dev:api     # server on http://localhost:8787
npm run dev:web     # web app on http://localhost:5173
```

Open http://localhost:5173 and sign in with one of the fictional accounts. The local password for all of them is `demo-1234`.

| Username | Role | Scope |
|---|---|---|
| `manager` | Center director | All branches |
| `admin` | System admin | All branches (setup) |
| `sup.anaqib` | Supervisor | Anaqib |
| `sup.wadi` | Supervisor | Wabra, Al-Ain and Al-Wadi |
| `sup.sharqi` | Supervisor | Al-Sharqi and Bani Ja'far |
| `sup.dhayah` | Supervisor | Dhayah |
| `sup.arari` | Supervisor | Al-Arari |
| `teacher.demo` | Teacher | Their own circles |

The seed creates 8 branches, circles, students and several weeks of uploaded history, so every screen has something to show. All names are generated and phone numbers start with zeros, so they belong to no one.

> **Important:** if `apps/api/.env` contains a `DATABASE_URL`, `npm run dev:api` and `npm run db:seed` connect to **that** database and apply migrations to it. To stay on the local database, run them with `SKIP_ENV_FILE=1`.

### Reset the local data

Stop the server, delete `markaz_alshifa_system_v2_clean/apps/api/.data/`, and run `npm run db:seed` again.

### Other useful commands

Run from `markaz_alshifa_system_v2_clean/`:

| Command | What it does |
|---|---|
| `npm test` | Runs every unit and server test once (Vitest) |
| `npx vitest run <file>` | Runs one test file |
| `npm run typecheck` | Type-checks every workspace and the browser tests |
| `npm run build` | Builds the domain package, the server and the web app |
| `npm run e2e` | Browser tests for every role (Playwright) on a fresh seeded database |
| `npm run db:migrate` | Applies pending SQL migrations to the configured database |
| `npm run db:seed` | Migrates, then seeds fictional data (skips whatever already exists) |
| `npm run build:vercel -w @alshifa/api` | Builds the server for Vercel into `.vercel/output` |

---

## Configuration

Settings come only from environment variables; there are no secrets in the code. Copy [.env.example](markaz_alshifa_system_v2_clean/.env.example) to `markaz_alshifa_system_v2_clean/apps/api/.env` for the server. The `.env` file is ignored by Git and must never be committed.

### Server (`apps/api`)

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | empty | PostgreSQL connection string. Empty means local PGlite. For Supabase use the **transaction pooler** URI on port **6543** |
| `PORT` | `8787` | HTTP port |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated origins allowed by CORS |
| `APP_URL` | empty | Address of the web app, for links inside notifications |
| `LOCAL_DATA_DIR` | `.data/pglite` | Folder for the local PGlite database |
| `SEED_PASSWORD` | `demo-1234` on PGlite only | Password for seeded accounts. **Required**, at least 10 characters, when seeding an external database |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | empty | Web Push keys. Without them, push is off and the in-app inbox still works |
| `VAPID_SUBJECT` | placeholder | Contact URL or `mailto:` sent to push services |
| `SKIP_ENV_FILE` | unset | Set to `1` to ignore `apps/api/.env` |
| `MIGRATIONS_DIR` | auto-detected | Override the migrations folder |

If `DATABASE_URL` is missing in a hosted environment (Vercel, Render or `NODE_ENV=production`), the server refuses to start rather than fall back to a temporary database that would lose data.

To create Web Push keys:

```bash
npx web-push generate-vapid-keys
```

### Web app (`apps/web`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8787` | Address of the application server |
| `VITE_BASE` | `/` | Base path; on GitHub Pages it is `/<repository-name>/` |

---

## Repository layout

```text
.
├── README.md
├── vercel.json                         ← builds the server on Vercel from the repository root
├── .github/workflows/
│   ├── ci.yml                          ← type-check, test, build and browser tests on every push and pull request
│   └── pages.yml                       ← deploys the web app to GitHub Pages
├── architecture/                       ← architecture work (Arabic)
│   ├── 00-analysis/                    ← requirements analysis: facts, rules, ASRs, open questions
│   ├── ADR/                            ← architecture decision records
│   ├── HLD/                            ← high-level design and its diagrams
│   ├── LLD/                            ← data model and ERDs
│   ├── reviews/                        ← dated architecture reviews
│   └── _visual-system/                 ← diagram style guide, tokens and the SVG→PNG render tool
├── markaz_alshifa_system_v2_clean/     ← the system itself (npm workspaces)
│   ├── packages/domain/src/            ← shared rules, Quran reference data, calendar, units, Arabic messages
│   ├── apps/api/src/                   ← application server (Node, Hono, TypeScript)
│   │   ├── main/                       ← entry point, app wiring, configuration, Vercel adapter
│   │   ├── modules/<module>/           ← one folder per module: application/, http/, infrastructure/
│   │   │                                 access, daily, identity, insights, monitoring, monthly,
│   │   │                                 notifications, organization, students, weekly
│   │   ├── shared/                     ← database adapters (pg, PGlite), migration runner, Excel helpers, events
│   │   ├── seed/  scripts/  ops/       ← fictional data, migrate and seed entry points, pilot reset
│   │   └── ../test/                    ← server tests
│   ├── apps/web/src/                   ← PWA (React, Vite), Arabic RTL, works offline
│   │   ├── pages/                      ← screens, grouped by role and task
│   │   ├── components/                 ← shared UI pieces
│   │   ├── lib/                        ← offline store, sync, router, screen logic (with tests)
│   │   └── styles/                     ← design tokens and app styles
│   ├── db/migrations/                  ← numbered SQL migrations
│   ├── e2e/                            ← browser tests per role (Playwright)
│   └── docs/                           ← design system, UX research, screen designs, user stories, ADR-0017
└── 1.3وثيقة متطلبات الإصدار الأول - مركز الشفاء.docx   ← the approved v1 requirements (Arabic)
```

Version 1 lived in `prototype/`. It was removed on 23 Dec 2026 after its code, migrations and documents were carried into version 2; it remains in the Git history.

---

## Architecture

![System context](architecture/HLD/diagrams/01-system-context.png)

The system is small in volume (a handful of accounts per role, about 1,500 students, roughly 78,000 weekly records a year) and large in constraints (offline phones, low data, low cost, one maintainer). **The constraints, not the data volume, drive the architecture**, so each decision picks the simplest option that meets them.

The containers view shows the deployable pieces and how they talk: the PWA on each phone, the application server, the database and the push service.

![Containers](architecture/HLD/diagrams/02-containers.png)

The diagram labels the session as a cookie; the running code sends a bearer token in the `Authorization` header (see [API overview](#api-overview)). A one-page visual summary of the version 1 architecture is in [architecture-overview.html](architecture/_visual-system/architecture-overview.html). Download it and open it in a browser, because GitHub shows HTML files as source.

### Key decisions

Each decision is recorded as an ADR with its context, the alternatives actually evaluated, and when to revisit it. The ADRs are in Arabic.

| ADR | Decision | Why |
|---|---|---|
| [0001](architecture/ADR/ADR-0001-architectural-style.md) | **Modular monolith**: one server, split internally by domain, one database | All rules in one place; the fewest moving parts for one maintainer |
| [0002](architecture/ADR/ADR-0002-supervisor-client.md) | **One PWA for every role** | One codebase, no app store, updates arrive by themselves |
| [0003](architecture/ADR/ADR-0003-offline-sync.md) | **Outbox of whole weeks** with an idempotency key; the server is the authority | One writer per circle makes conflicts rare, so no two-way database sync is needed |
| [0004](architecture/ADR/ADR-0004-database-model.md) | **Relational, PostgreSQL** | The data and its rules are relational by nature |
| [0005](architecture/ADR/ADR-0005-database-hosting.md) | **Supabase free plan, used as plain PostgreSQL only** | Free today, and portable: the browser never talks to Supabase and no Supabase-specific service is used |
| [0006](architecture/ADR/ADR-0006-authentication-authorization.md) | **Accounts created by the admin**, long sessions, access by **role and scope** enforced on the server | A user sees only their branches or circles; the limit is on the data, not the UI |
| [0007](architecture/ADR/ADR-0007-notifications.md) | **In-app notification inbox**, plus Web Push | Simpler and cheaper than WhatsApp; the inbox is the source of truth |
| [0008](architecture/ADR/ADR-0008-memorization-position.md) | Position = unit + from + to, with **optional ayah numbers** for a single surah | Teachers write ayah numbers for some surahs only |
| [0012](architecture/ADR/ADR-0012-export-pdf-excel.md) | Excel generated on the server (exceljs); PDF through the browser's print | Avoids broken Arabic shaping in PDF libraries. *Proposed* |
| [0013](architecture/ADR/ADR-0013-technology-stack.md) | **TypeScript on both sides** with a shared rules package | A validation rule is written once and runs in the offline UI, the Excel reader and the server |
| [0015](architecture/ADR/ADR-0015-application-hosting.md) | Web on **GitHub Pages**, server on **Vercel**, database on **Supabase**, all on free plans | Zero running cost today |
| [0016](architecture/ADR/ADR-0016-module-boundaries-and-ports.md) | **Module boundaries and table ownership**, enforced by tests | One owner per table; ports only where change is expected |
| [0017](markaz_alshifa_system_v2_clean/docs/ADR-0017-extension-points.md) | **Four extension points**: permissions, roles as data, notification channels, position units | The places where the center's needs are expected to change, without rewriting the core |

### How a week travels

1. The supervisor opens a circle. The app already holds that branch's students, settings and the last uploaded week (pulled on open, on reconnect and every 5 minutes), so entry works offline.
2. Every change is saved as a **local draft** in IndexedDB. Drafts are never sent.
3. "Upload" turns the whole week into **one command** with an idempotency key generated on the phone, and puts it in the **outbox**.
4. When a connection exists, the outbox sends `PUT /weeks`. The server validates it with the same shared rules, applies it in one transaction, and locks the sheet. If the same key arrives twice, the server returns the first result and changes nothing.
5. If the server refuses (validation error, already locked), the reason comes back in Arabic and the week stays on the phone for correction.
6. The director gets a notification. Monthly reports are computed from the uploaded weeks.

### Tech stack

| Part | Technology |
|---|---|
| Web app | React 19, Vite, `vite-plugin-pwa` (Service Worker), `idb-keyval` (IndexedDB) |
| Server | Node.js, [Hono](https://hono.dev), TypeScript, built with tsup |
| Shared rules | `@alshifa/domain`, a plain TypeScript package used by the web app and the server |
| Database | PostgreSQL (`pg`) in production, PGlite locally and in tests |
| Excel | exceljs, on the server |
| Push | `web-push` with VAPID keys |
| Tests | Vitest (unit and server), Playwright (browser) |
| Hosting | GitHub Pages (web), Vercel Hobby function in `dub1` (server), Supabase free in `eu-west-1` (database) |

---

## Domain rules

The business rules are written **once** in [packages/domain](markaz_alshifa_system_v2_clean/packages/domain) and used by the web app (offline), the Excel reader and the server. The full catalogue, with the source of each rule, is in [architecture/00-analysis/requirements-analysis.md](architecture/00-analysis/requirements-analysis.md). The ones that matter most day to day:

- **Every student has one unique ID** and is never registered twice. A duplicate four-part name in the same branch warns and waits for confirmation.
- **A student is never deleted.** Only their status changes: regular, dropout, transferred, completed (*khatim*), left. Their memorization record follows them if they move circles.
- **Attendance = meeting days − absences − excused days**, and absences + excused days cannot exceed the meeting days. The number of meeting days is stored inside every weekly record, because a circle's days can change.
- **Memorization and review** are always "unit + from + to", picked from lists (surahs, juz', pages), never free text. Units are a reference table, so a new unit is a row, not a schema change. A backward step from last week warns and needs confirmation, measured in the student's own direction (from Al-Baqarah or from An-Nas).
- **The study week starts on Saturday** and belongs to the month its Saturday falls in. It is shown with numeric dates from Saturday to the last study day (Wednesday by default, a setting).
- **Work time is fixed, reporting time is free.** Uploading a week and approving a month stay fixed units of accountability. Reports can be viewed, printed and exported for any period. A period always becomes whole weeks (a week counts if its Saturday is inside it). The longest period per role is a setting the admin changes at any time.
- **A branch counts from its go-live week.** Before it, the branch is not on the dashboard, in reminders or in monthly reports. The director sets and changes it freely.
- **A circle that has not uploaded shows "not uploaded", never zero.**
- **Upload is the supervisor's approval** and locks the sheet. Corrections go through an edit request that the director approves (the sheet then opens for one more upload) or refuses.
- **Dropout** = N consecutive weeks of full absence without excuse (N is a setting, initially 4). An excuse breaks the streak; a week that was never uploaded neither adds to it nor breaks it.
- **The monthly report is derived, never entered.** Only the director approves or returns it.
- **The donor report contains aggregate numbers only**, no names and no photos.
- **Student counts include only "regular" and "dropout" students.**

---

## API overview

All endpoints return JSON unless noted. Errors carry an Arabic message for the user and, for week validation, a list of details per student. Every endpoint except `/health`, `/auth/login` and `/auth/help` needs a bearer token:

```http
Authorization: Bearer <token>
```

Sessions last 30 days; tokens are stored only as SHA-256 hashes. Access to each record is checked on the server against the user's permissions and scope.

Security-related error codes:

| Status | Code | When |
|---|---|---|
| 401 | `UNAUTHENTICATED` | No valid session, wrong username or password, or an expired temporary password |
| 403 | `FORBIDDEN` | The user lacks the permission, or the record is outside their scope |
| 403 | `PASSWORD_CHANGE_REQUIRED` | The user still has a temporary password; only `GET /me`, `POST /auth/change-password` and `POST /auth/logout` are allowed |
| 429 | `TOO_MANY_REQUESTS` | Sign-in is locked after too many failed attempts; `retryAfterMinutes` says when to try again |

| Area | Endpoints |
|---|---|
| Health and auth | `GET /health` · `POST /auth/login` · `POST /auth/logout` · `GET /auth/help` · `POST /auth/change-password` · `GET /me` |
| Sync | `GET /sync/bootstrap` (everything the phone needs to work offline) · `GET /branches/:id` |
| Branch go-live | `PUT /branches/:id/launch` · `PUT /branches/:id/official` |
| Daily (teacher) | `GET /daily/recitation-types` · `GET /daily/:circleId/:date` · `PUT /daily/attendance` · `PUT /daily/recitations` |
| Weeks | `PUT /weeks` (upload a whole week, idempotent) · `GET /weeks/:circleId/:weekStart` · `GET …/template.xlsx` · `POST …/import` · `GET …/export.xlsx` |
| Edit requests | `POST /weeks/:circleId/:weekStart/edit-request` · `GET /edit-requests` · `POST /edit-requests/:id/decide` |
| Students and circles | `POST /students` · `PATCH /students/:id` · `POST /students/:id/transfer` · `GET /students/:id/history` · `GET /memorization-paths` · `GET/PUT /students/:id/memorization-path` · `PUT /circles/:id/order` · `GET /circles/directory` |
| Follow-up | `GET /dashboard` · `POST /reminders` · `GET /insights?from=&to=` · `POST /export/table` |
| Monthly reports | `GET /monthly` · `GET /monthly/waiting` · `POST /monthly/approve-sound` · `GET /monthly/:circleId/:month` · `POST …/approve` · `POST …/return` · `GET …/export.xlsx` |
| Donor report | `GET /reports/supporters` · `POST /reports/supporters` |
| Notifications | `GET /notifications` · `POST /notifications/read` · `GET /notifications/channels` · `PUT /notifications/channels/:id` · `GET /push/key` · `POST /push/subscribe` · `POST /push/unsubscribe` |
| Announcements | `GET /announcements/options` · `POST /announcements/preview` · `POST /announcements` · `GET /announcements/sent` · `GET /announcements/:id` |
| Monitoring | `GET /admin/ops?kind=&before=` (last-24-hour summary and operations events) · `GET /admin/audit?action=&before=` (audit log). Admin only (`ops.view`) |
| Admin | `GET/POST /admin/users` · `PATCH /admin/users/:id` · `PUT /admin/users/:id/permissions` · `GET /admin/roles` · `PUT /admin/roles/:code` · `POST/PATCH /admin/branches` · `POST/PATCH /admin/teachers` · `POST/PATCH /admin/circles` · `PUT /admin/settings` · `GET/PUT /admin/grades` · `GET/PUT /admin/daily/recitation-types` |
| Initial rosters | `GET /admin/roster/:circleId/template.xlsx` · `POST /admin/roster/:circleId/preview` · `POST /admin/roster/:circleId/commit` |

The app is wired in [apps/api/src/main/app.ts](markaz_alshifa_system_v2_clean/apps/api/src/main/app.ts), and each module's routes are in `apps/api/src/modules/<module>/http/routes.ts`. Request and response types shared with the web app are in [packages/domain/src/contracts.ts](markaz_alshifa_system_v2_clean/packages/domain/src/contracts.ts).

---

## Database and migrations

The data model, with conceptual, logical and physical ERDs, is described in [architecture/LLD/02-data-model.md](architecture/LLD/02-data-model.md). A current schema summary is in [databaseschemas.md](markaz_alshifa_system_v2_clean/docs/databaseschemas.md).

Rules for every schema change:

1. **Every change is a numbered SQL file** in [db/migrations](markaz_alshifa_system_v2_clean/db/migrations) (`0018_<what-it-does>.sql`). Never edit a migration that has already been applied; add a new one.
2. **Every new table enables Row-Level Security** in its own migration (`alter table … enable row level security;`). The public Supabase key has no rights at all (migration 0005), so only the server, through its own connection, can read or write. The test [db-access.test.ts](markaz_alshifa_system_v2_clean/apps/api/test/db-access.test.ts) fails if a table is missing RLS.
3. **Standard PostgreSQL only.** No Supabase-specific features (auth, functions, storage, realtime, auto REST), so the database can move to any PostgreSQL host.
4. **Migrations are not applied on Vercel.** Before merging a pull request that adds a migration: back up production, test the migration on a restored copy, run `npm run db:migrate` against production from your machine, and only then merge.

Current migrations:

| # | Content |
|---|---|
| 0001–0007 | Core tables; weeks, reports and notifications; week lock and edit requests; status dates and reminders; closing public access; one supervisor per branch; ayah ranges |
| 0008 | Branch go-live week |
| 0009 | Roles as data, per-user permissions, branch scope for any role |
| 0010 | Position units as a reference table |
| 0011 | Pluggable notification channels |
| 0012 | Announcements |
| 0013 | Teacher role, scoped to circles |
| 0014 | Teacher account setup, memorization paths, page unit |
| 0015 | Admin setting for self-service password change |
| 0016 | Daily attendance and recitation, separate from the weekly sheet |
| 0017 | Grading scale (excellent, very good, good, acceptable) and daily recitation types |
| 0018 | Operations events (server errors and rejected writes, kept 90 days), a time index on the audit log, and the `ops.view` permission for the admin |

---

## Testing and CI

Run from `markaz_alshifa_system_v2_clean/`:

```bash
npm test             # 38 test files, 399 tests
npm run typecheck
npm run e2e          # browser tests for every role
```

What the tests cover:

- **Domain rules**: attendance, memorization comparison in both directions, calendar and month membership, periods, monthly derivation, report documents, extension points ([packages/domain/src/*.test.ts](markaz_alshifa_system_v2_clean/packages/domain/src)).
- **Server**: the API end to end on an in-memory PGlite database, the weekly and daily workflows, week locking and edit requests, management actions, the Excel import, module boundaries, and the database access check ([apps/api/test/](markaz_alshifa_system_v2_clean/apps/api/test)).
- **Screen logic** in the web app: entry, circles ordering, sections, setup readiness, statistics thresholds, student lists, tasks, sync and app updates ([apps/web/src/lib/*.test.ts](markaz_alshifa_system_v2_clean/apps/web/src/lib)).
- **Browser tests** ([e2e/](markaz_alshifa_system_v2_clean/e2e)): every screen, then each role's main flows, on a fresh seeded PGlite database that touches no other data.

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs two jobs on Node 22 for every push to `main` and every pull request: `check` (`npm ci`, type-check, tests, build) and `e2e` (browser tests). A pull request should not be merged while CI is red.

---

## Deployment

| Part | Where | How it deploys |
|---|---|---|
| Web app (static PWA) | GitHub Pages | [pages.yml](.github/workflows/pages.yml) builds and publishes on every push to `main` that touches the web app or the domain package |
| Server | Vercel (Hobby), region `dub1`, one function | Vercel builds on every merge to `main` using [vercel.json](vercel.json) at the repository root and [build-vercel.mjs](markaz_alshifa_system_v2_clean/apps/api/scripts/build-vercel.mjs) |
| Database | Supabase (free), `eu-west-1` | Migrations applied by hand with `npm run db:migrate` |

### First-time setup

1. **Database.** Create a Supabase project. Copy the transaction pooler connection string (port 6543) into `markaz_alshifa_system_v2_clean/apps/api/.env` as `DATABASE_URL`, then run `npm run db:migrate`. To seed fictional data there, set `SEED_PASSWORD` (10+ characters) and run `npm run db:seed`.
2. **Server.** Import the repository into Vercel, with the **repository root** as the root directory. In *Settings → Environment Variables* set `DATABASE_URL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `APP_URL` and `ALLOWED_ORIGINS` (the GitHub Pages origin, for example `https://<user>.github.io`). Enter these values only in the Vercel dashboard, never in the repository.
3. **Web app.** In the GitHub repository, enable Pages with *GitHub Actions* as the source, and add a repository **variable** (not a secret) named `API_URL` with the Vercel server address. The Pages workflow stops with an error if it is missing.

Notes:

- The Vercel Hobby plan is for non-commercial use. The center is a charity and the system earns nothing; revisit this if that changes.
- The function timeout is set to 30 seconds; the longest operation (Excel upload) takes a few seconds.
- The web app updates itself without being reopened. If an update arrives while a week is being entered, the user sees an "update now" bar and decides; what they entered is kept.

---

## Security and privacy

- **The browser talks only to the application server.** Only the server holds the database connection.
- **Authorization is enforced on the server** for every request, by permission and scope. Hiding something in the UI is never the protection.
- **Passwords** are hashed with Node's built-in scrypt; session tokens are stored as SHA-256 hashes.
- **Sign-in limits:** 5 failed attempts in 10 minutes lock the username for 15 minutes, 10 in a row lock it for an hour, and 30 from one network address lock that address. Unknown usernames are treated the same, so a response never reveals whether an account exists. Failed attempts are written to the audit log, without the password.
- **Temporary passwords** expire after 7 days. Until it is changed, the server allows nothing except changing it, reading the account and signing out.
- **Changing a password or deactivating an account** ends the account's sessions; a user who changes their own password keeps only the current one.
- **Row-Level Security** is enabled on every table, and the public Supabase role has no privileges.
- **No secrets in the repository.** Configuration comes from environment variables; `.env` files are ignored by Git. The repository is public, so CI and workflows never print secrets or data.
- **Fictional data only** until the director approves the system and the daily backup runs.
- **Privacy by design:** the donor report is built from aggregates, never from individual records; teachers' and guardians' phone numbers are visible only to management and the branch's supervisor.
- **Excel uploads** are checked with the shared rules, and their summary is shown for confirmation before anything is saved.

The open privacy question for the director: whether the dropout list should show the guardian's phone number to her and to the supervisor.

The full strategy covers authentication, authorization, data protection, device security, backup, monitoring and incident response. It is in [Security and protection strategy](architecture/HLD/07-cross-cutting-security.md), in Arabic. Its section 16.1 tracks which pre-production items are done and which are still open, such as the daily backup, security headers and dependency scanning.

---

## Documentation map

Most project documents are in Arabic.

| Document | What it answers |
|---|---|
| [Requirements v1 (Word)](<1.3وثيقة متطلبات الإصدار الأول - مركز الشفاء.docx>) | The approved problem, goals, scope, user stories, Excel template, pilot plan and decisions |
| [Requirements analysis](architecture/00-analysis/requirements-analysis.md) | Facts with architectural impact, rules, ASRs, settled and open questions, risks |
| [Architecture workspace](architecture/README.md) | Phases, approval gates, document plan and conventions |
| [ADR index](architecture/ADR/README.md) | Every decision and its status |
| [ADR-0017: extension points](markaz_alshifa_system_v2_clean/docs/ADR-0017-extension-points.md) | Why and how version 2 was restructured |
| [Security and protection strategy](architecture/HLD/07-cross-cutting-security.md) | Authentication, authorization, data and device protection, backup, monitoring and incident response |
| [Data model](architecture/LLD/02-data-model.md) and [schema summary](markaz_alshifa_system_v2_clean/docs/databaseschemas.md) | Tables, constraints and ERDs |
| [User stories](markaz_alshifa_system_v2_clean/docs/user-stories.md) | What each role needs to do |
| [UX research and information architecture](markaz_alshifa_system_v2_clean/docs/ux/ux-research-and-ia.md) | Tasks, decisions and the information each role needs; navigation per role |
| [UI design principles](markaz_alshifa_system_v2_clean/docs/ux/ui-design-principles.md) and [design system](markaz_alshifa_system_v2_clean/docs/design-system.md) | Visual identity, components and writing style |
| [Screen designs](markaz_alshifa_system_v2_clean/docs/design/) | The chosen layout for each reshaped screen |
| [User verification session](markaz_alshifa_system_v2_clean/docs/feedback/user-verification-session.md) | The planned session with a supervisor and the director |
| [Switch-day runbook](markaz_alshifa_system_v2_clean/docs/switch/README.md) | How production moved from version 1 to version 2 (historical) |

Every statement in the architecture documents is tagged **confirmed**, **inferred**, **assumption** or **decision needed**, so it is always clear what the design stands on.

---

## Contributing

The project follows a need-first workflow: a change starts from a user need and a recorded decision, not from code.

1. **Check the scope.** A request outside the approved scope is recorded for the next version, not built now.
2. **Decide before building.** A change to the architecture, a rule or a workflow gets an ADR (or an update to the requirements analysis), with the date and who decided. ADRs stay *Proposed* until the project owner accepts them.
3. **Design screens with the user.** For a new or reshaped screen, prepare several distinct layouts, let the owner choose one, build it, and show real screenshots before merging.
4. **Branch and pull request.** Never commit to `main` directly. Open a pull request with a clear description; CI must be green.

### Code conventions

- **Rules live in `packages/domain`.** If the web app, the Excel reader and the server need the same check, it is written once there, with tests.
- **Respect module boundaries.** Each table has one owning module; other modules go through its ports ([ADR-0016](architecture/ADR/ADR-0016-module-boundaries-and-ports.md)).
- **Arabic first.** Every user-facing string and error message is clear Arabic. The layout is right-to-left from the ground up. Entry is by picking, not typing.
- **Schema changes are migrations** (see [Database and migrations](#database-and-migrations)), and every new table enables RLS.
- **Every new endpoint checks permission and scope on the server** and has tests for both allowed and refused access.
- **No secrets and no real data** in commits, tests, fixtures or screenshots.
- Comments in the code are in Arabic, explaining *why* rather than *what*.

### Before opening a pull request

```bash
cd markaz_alshifa_system_v2_clean
npm run typecheck && npm test && npm run build
```

---

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `npm run dev:api` touched a remote database | `apps/api/.env` has a `DATABASE_URL`. Run with `SKIP_ENV_FILE=1` to use local PGlite |
| Server exits with "DATABASE_URL غير مضبوط" | You are in a hosted or production environment without `DATABASE_URL`. Set it; the server refuses to run on a throwaway database |
| Seeding an external database exits early | Set `SEED_PASSWORD` to at least 10 characters |
| The web app cannot reach the server (CORS error) | Add the web app's origin to `ALLOWED_ORIGINS` on the server |
| Supabase connection hangs | Use the transaction pooler on port **6543**; port 5432 did not respond from the center's network during setup |
| Push notifications never arrive | `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are missing, or the browser did not grant permission. The in-app inbox still works |
| Every Vitest suite fails with "Cannot read properties of undefined (reading 'config')" on Windows | The shell reports the drive as `D:` (Git Bash). Run the tests from PowerShell or `cmd` with a `d:\…` path |
| The Pages workflow fails at "Require API_URL" | Add the repository variable `API_URL` with the server address |

---

## Roadmap

In order:

1. **Readiness (M5):** encrypted automated daily backup through GitHub Actions, a tested restore and migration to another PostgreSQL host, performance checks, a demo script.
2. **Verification session** with a supervisor and the director; decide the open thresholds and the progress measure.
3. **Pilot** in one branch: setup and training, weekly entry and one full monthly approval, then measuring the four goals.
4. **Rollout** to the other branches, if the pilot meets its conditions: all weeks uploaded on time, the monthly report approved from the data with no manual compiling, and the student count matching the branch's own count.

Later versions will be planned from what the pilot shows, using the same need-first workflow.

---

## License

No license has been chosen for this repository yet. Until one is added, all rights are reserved by the project owner.
