-- 0014: تهيئة حساب المعلم ومسارات حفظ قابلة للتتبع ووحدة الصفحة.

alter table users
  add column must_change_password boolean not null default false,
  add column password_changed_at timestamptz,
  add column temporary_password_expires_at timestamptz;

create table memorization_paths (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  label text not null unique,
  kind text not null check (kind in ('mushaf', 'reverse', 'juz_then_baqara', 'custom')),
  is_active boolean not null default true,
  sort_order smallint not null
);

insert into memorization_paths (code, label, kind, sort_order) values
  ('mushaf', 'ترتيب المصحف', 'mushaf', 1),
  ('reverse', 'من الناس نزولاً', 'reverse', 2),
  ('juz_baqara', 'الأجزاء ثم البقرة وما بعدها', 'juz_then_baqara', 3);

create table student_memorization_paths (
  id bigint generated always as identity primary key,
  student_id integer not null references students (id),
  path_code text not null references memorization_paths (code),
  start_unit text references position_units (code),
  start_number smallint,
  start_ayah smallint,
  start_page smallint,
  changed_by integer references users (id),
  changed_at timestamptz not null default now(),
  constraint memorization_path_page_range check (start_page is null or start_page between 1 and 604)
);

create index student_memorization_paths_current_idx
  on student_memorization_paths (student_id, changed_at desc);

  alter table memorization_paths enable row level security;
alter table student_memorization_paths enable row level security;

insert into position_units (code, max_n, has_ayahs)
values ('page', 604, false)
on conflict (code) do update set max_n = excluded.max_n, has_ayahs = excluded.has_ayahs;
