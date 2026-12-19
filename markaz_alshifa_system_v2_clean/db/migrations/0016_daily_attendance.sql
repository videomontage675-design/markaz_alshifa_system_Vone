-- 0016: سجلات الحضور والتسميع اليومية المستقلة عن الكشف الأسبوعي.

create table daily_recitation_types (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  label text not null unique,
  is_active boolean not null default true,
  sort_order smallint not null
);

insert into daily_recitation_types (code, label, sort_order) values
  ('new_memorization', 'حفظ جديد', 1),
  ('review', 'مراجعة', 2),
  ('consolidation', 'تثبيت', 3),
  ('new_quarter', 'ربع جديد', 4);

create table daily_attendance (
  id bigint generated always as identity primary key,
  student_id integer not null references students (id),
  circle_id integer not null references circles (id),
  attendance_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  note text,
  recorded_by integer not null references users (id),
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, attendance_date)
);

create index daily_attendance_circle_date_idx on daily_attendance (circle_id, attendance_date);

create table daily_recitations (
  id uuid primary key,
  student_id integer not null references students (id),
  circle_id integer not null references circles (id),
  recitation_date date not null,
  type_code text not null references daily_recitation_types (code),
  range_unit text not null references position_units (code),
  range_from smallint not null,
  range_to smallint not null,
  range_from_ayah smallint,
  range_to_ayah smallint,
  grade text references grade_scale (code),
  note text,
  recorded_by integer not null references users (id),
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (range_from <= range_to),
  check ((range_from_ayah is null and range_to_ayah is null)
      or (range_from_ayah is not null and range_to_ayah is not null
          and range_from_ayah > 0 and range_to_ayah >= range_from_ayah))
);

create index daily_recitations_circle_date_idx on daily_recitations (circle_id, recitation_date);
create index daily_recitations_student_date_idx on daily_recitations (student_id, recitation_date desc);

create table daily_processed_commands (
  idempotency_key uuid primary key,
  kind text not null check (kind in ('attendance', 'recitation')),
  result jsonb not null,
  created_at timestamptz not null default now()
);

alter table daily_recitation_types enable row level security;
alter table daily_attendance enable row level security;
alter table daily_recitations enable row level security;
alter table daily_processed_commands enable row level security;
