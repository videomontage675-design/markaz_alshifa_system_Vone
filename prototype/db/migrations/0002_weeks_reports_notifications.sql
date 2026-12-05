-- 0002: رفع الأسبوع دون تكرار، والتقرير الشهري واعتماده، والإشعارات، وموضع الحفظ من الكشف الأول.
-- المرجع: ADR-0003 (الأوامر)، ADR-0007 (الإشعارات)، ADR-0010 (لقطة الشهري المعتمد)، ق-02 (الكشوف).

-- ═══ الأوامر المعالَجة (ADR-0003) ═════════════════════════════════
-- كل مفتاح عدم تكرار وصل مرة يُحفظ هنا إلى الأبد، فلا يعود أمر قديم متأخر فيستبدل أسبوعاً أحدث منه.
create table processed_commands (
  idempotency_key  uuid primary key,
  submission_id    bigint not null references week_submissions (id),
  user_id          integer not null references users (id),
  processed_at     timestamptz not null default now()
);

alter table week_submissions
  add column source text not null default 'app' check (source in ('app', 'excel'));

-- مفتاح آخر أمر فقط؛ المرجع الدائم في processed_commands
alter table week_submissions drop constraint week_submissions_idempotency_key_key;

create index weekly_records_student_week_idx on weekly_records (student_id, week_start desc);
create index week_submissions_week_idx on week_submissions (week_start);

-- ═══ موضع الحفظ من الكشف الأول (ق-02، §6) ══════════════════════════
alter table students
  add column initial_hifz_unit text check (initial_hifz_unit in ('surah', 'juz')),
  add column initial_hifz_from smallint,
  add column initial_hifz_to   smallint,
  add constraint students_initial_hifz_check check (
    (initial_hifz_unit is null and initial_hifz_from is null and initial_hifz_to is null) or
    (initial_hifz_unit is not null and initial_hifz_from >= 1 and initial_hifz_from <= initial_hifz_to and
     initial_hifz_to <= case initial_hifz_unit when 'surah' then 114 else 30 end));

-- ═══ التقرير الشهري (ق-11) ═══════════════════════════════════════
-- لكل حلقة في كل شهر. يُحسب من الأسابيع حتى تعتمده المديرة، فيُجمَّد في snapshot (ADR-0010).
create table monthly_reports (
  circle_id                integer not null references circles (id),
  month                    text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status                   text not null default 'draft'
                             check (status in ('draft', 'supervisor_approved', 'approved', 'returned')),
  supervisor_approved_by   integer references users (id),
  supervisor_approved_at   timestamptz,
  manager_approved_by      integer references users (id),
  manager_approved_at      timestamptz,
  returned_by              integer references users (id),
  returned_at              timestamptz,
  return_note              text check (char_length(return_note) <= 500),
  snapshot                 jsonb,
  updated_at               timestamptz not null default now(),
  primary key (circle_id, month),
  check (status <> 'approved' or snapshot is not null),
  check (status <> 'returned' or return_note is not null)
);

-- ═══ الإشعارات (ADR-0007) ════════════════════════════════════════
create table notifications (
  id          bigint generated always as identity primary key,
  user_id     integer not null references users (id),
  kind        text not null check (kind in ('week_submitted', 'dropout', 'monthly_submitted', 'monthly_approved', 'monthly_returned')),
  title       text not null,
  body        text not null,
  link        text,
  -- يمنع تكرار الإشعار نفسه (مثل تنبيه المنقطع عند إعادة رفع الأسبوع)
  dedupe_key  text,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     integer not null references users (id),
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user_idx on push_subscriptions (user_id);
