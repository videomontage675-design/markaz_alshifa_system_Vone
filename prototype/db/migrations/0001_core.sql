-- 0001: الجداول الأساسية (م0) والأسبوع (م1).
-- المرجع: architecture/LLD/02-data-model.md · قيود ن-3 و ن-4: PostgreSQL قياسية، بلا امتدادات.

-- ═══ السجل: الفروع والمستخدمون والصلاحيات ═══════════════════════════

create table branches (
  id          smallint generated always as identity primary key,
  name        text not null unique,
  status      text not null default 'active' check (status in ('active', 'suspended')),
  created_at  timestamptz not null default now()
);

create table users (
  id             integer generated always as identity primary key,
  username       text not null unique check (username = lower(username) and length(username) between 3 and 40),
  display_name   text not null,
  role           text not null check (role in ('manager', 'admin', 'supervisor')),
  password_hash  text not null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- المشرف ← فروعه (واحد إلى متعدد، §2)
create table supervisor_branches (
  user_id    integer  not null references users (id),
  branch_id  smallint not null references branches (id),
  primary key (user_id, branch_id)
);

create function check_supervisor_role() returns trigger language plpgsql as $$
begin
  if (select role from users where id = new.user_id) <> 'supervisor' then
    raise exception 'لا يُربط بالفروع إلا حساب مشرف' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger supervisor_branches_role
  before insert or update on supervisor_branches
  for each row execute function check_supervisor_role();

-- جلسات الدخول (ADR-0006): الرمز يُحفظ مجزّأً لا كما هو
create table sessions (
  id            bigint generated always as identity primary key,
  user_id       integer not null references users (id),
  token_hash    text not null unique,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  last_seen_at  timestamptz,
  revoked_at    timestamptz
);
create index sessions_user_idx on sessions (user_id);

-- ═══ المعلمون والحلقات والطلاب ══════════════════════════════════════

create table teachers (
  id          integer generated always as identity primary key,
  full_name   text not null,
  phone       text,
  branch_id   smallint not null references branches (id),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table circles (
  id            integer generated always as identity primary key,
  branch_id     smallint not null references branches (id),
  teacher_id    integer  not null references teachers (id),
  name          text not null,
  gender        text not null check (gender in ('male', 'female')),
  meeting_days  smallint not null check (meeting_days between 1 and 7),  -- أ-2
  status        text not null default 'active' check (status in ('active', 'inactive')),
  created_at    timestamptz not null default now(),
  unique (branch_id, name)
);

-- الرقم الفريد للطالب (R1) هو المعرّف نفسه، ويبدأ من 1001 ليتميز بصرياً
create table students (
  id                      integer generated always as identity (start with 1001) primary key,
  full_name               text not null,
  name_key                text not null,                                   -- R2
  gender                  text not null check (gender in ('male', 'female')),
  birth_year              smallint check (birth_year between 1940 and 2100),  -- أ-6
  circle_id               integer not null references circles (id),
  guardian_phone          text,
  enrolled_on             date not null default current_date,
  status                  text not null default 'regular'
                            check (status in ('regular', 'dropout', 'transferred', 'khatim', 'left')),
  memorization_direction  text not null check (memorization_direction in ('forward', 'backward')),  -- ج-2
  notebook_order          integer not null default 0,                      -- §6 ترتيب الدفتر
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index students_circle_idx on students (circle_id, notebook_order);
create index students_name_key_idx on students (name_key);

-- R4: لا يُحذف سجل طالب، بل تتغير حالته
create function forbid_delete() returns trigger language plpgsql as $$
begin
  raise exception 'لا يُحذف هذا السجل؛ تُغيَّر حالته (R4)' using errcode = 'P0001';
end $$;

create trigger students_no_delete before delete on students
  for each row execute function forbid_delete();

-- R3، ق-10: النقل يحفظ تاريخه، والسجل يتبع رقم الطالب
create table student_transfers (
  id              bigint generated always as identity primary key,
  student_id      integer not null references students (id),
  from_circle_id  integer not null references circles (id),
  to_circle_id    integer not null references circles (id),
  transferred_on  date not null,
  by_user_id      integer not null references users (id),
  created_at      timestamptz not null default now(),
  check (from_circle_id <> to_circle_id)
);

-- ═══ الإعدادات (م غ-10) ════════════════════════════════════════════

create table grade_scale (
  code        text primary key,
  label       text not null unique,
  sort_order  smallint not null,
  is_active   boolean not null default true
);

insert into grade_scale (code, label, sort_order) values
  ('very_good', 'جيد جداً', 1),
  ('good',      'جيد',      2),
  ('average',   'متوسط',    3),
  ('weak',      'ضعيف',     4);

create table settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  integer references users (id),
  updated_at  timestamptz not null default now()
);

insert into settings (key, value) values
  ('dropout_weeks',       '4'),                                  -- أ-7
  ('upload_deadline',     '{"weekday": 4, "time": "20:00"}'),    -- ج-4 [افتراض: الخميس 20:00 حتى يضبطه مسؤول النظام]
  ('default_direction',   '"backward"');                         -- ج-2 [افتراض: من الناس حتى يُضبط]

-- ═══ الأسبوع (م1) ══════════════════════════════════════════════════

-- رفع أسبوع حلقة = اعتماد المشرف (ج-5). الرفع الثاني يستبدل الأول (R12).
create table week_submissions (
  id                bigint generated always as identity primary key,
  circle_id         integer  not null references circles (id),
  week_start        date     not null check (extract(isodow from week_start) = 6),  -- R17: السبت
  meeting_days      smallint not null check (meeting_days between 1 and 7),       -- R19
  idempotency_key   uuid     not null unique,                                      -- ADR-0003
  submitted_by      integer  not null references users (id),
  submitted_at      timestamptz not null default now(),
  revision          smallint not null default 1,
  locked_at         timestamptz,                                                   -- R16
  unique (circle_id, week_start)
);

create table weekly_records (
  submission_id         bigint   not null references week_submissions (id) on delete cascade,
  student_id            integer  not null references students (id),
  week_start            date     not null,
  absence_days          smallint not null check (absence_days >= 0),
  excuse_days           smallint not null check (excuse_days >= 0),
  hifz_unit             text     not null check (hifz_unit in ('surah', 'juz')),
  hifz_from             smallint not null,
  hifz_to               smallint not null,
  review_unit           text check (review_unit in ('surah', 'juz')),           -- null = لا مراجعة (R14)
  review_from           smallint,
  review_to             smallint,
  grade                 text not null references grade_scale (code),
  note                  text check (char_length(note) <= 200),
  regression_confirmed  boolean not null default false,                           -- R8
  primary key (submission_id, student_id),
  unique (student_id, week_start),
  check (hifz_from <= hifz_to and hifz_from >= 1 and
         hifz_to <= case hifz_unit when 'surah' then 114 else 30 end),
  check ((review_unit is null and review_from is null and review_to is null) or
         (review_unit is not null and review_from >= 1 and review_from <= review_to and
          review_to <= case review_unit when 'surah' then 114 else 30 end))
);

-- R6 + R19: الغياب والعذر لا يتجاوزان أيام الانعقاد المحفوظة في الأسبوع
create function check_week_days() returns trigger language plpgsql as $$
declare md smallint;
begin
  select meeting_days into md from week_submissions where id = new.submission_id;
  if new.absence_days + new.excuse_days > md then
    raise exception 'مجموع الغياب والعذر أكبر من أيام انعقاد الحلقة' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger weekly_records_days
  before insert or update on weekly_records
  for each row execute function check_week_days();

-- ═══ التدقيق (ASR-08) ═════════════════════════════════════════════

create table audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  user_id    integer references users (id),
  action     text not null,
  entity     text not null,
  entity_id  text,
  details    jsonb
);
create index audit_log_entity_idx on audit_log (entity, entity_id);
