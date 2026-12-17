-- 0010: وحدات الموضع جدول مرجعي لا قيود ثابتة (ADR-0017، مقترح).
-- كانت الوحدات وحدودها (surah ≤ 114، juz ≤ 30) مكتوبة في قيود weekly_records وstudents، فكل وحدة جديدة (صفحة، حزب)
-- تعني إعادة كتابة أربعة قيود. الآن: صف في position_units، ومواصفة في packages/domain/src/units.ts.
-- لا يُمسّ أي سجل، والقواعد المفروضة هي نفسها.

create table position_units (
  code       text primary key check (code ~ '^[a-z]{2,20}$'),
  max_n      smallint not null check (max_n > 0),
  has_ayahs  boolean not null default false
);
insert into position_units (code, max_n, has_ayahs) values ('surah', 114, true), ('juz', 30, false);
alter table position_units enable row level security;

-- ═══ weekly_records ═══════════════════════════════════════════════
alter table weekly_records
  drop constraint weekly_records_hifz_unit_check,
  drop constraint weekly_records_review_unit_check,
  drop constraint weekly_records_check,
  drop constraint weekly_records_check1,
  add constraint weekly_records_hifz_unit_fkey foreign key (hifz_unit) references position_units (code),
  add constraint weekly_records_review_unit_fkey foreign key (review_unit) references position_units (code),
  add constraint weekly_records_hifz_order check (hifz_from >= 1 and hifz_from <= hifz_to),
  add constraint weekly_records_review_shape check (
    (review_unit is null and review_from is null and review_to is null) or
    (review_unit is not null and review_from >= 1 and review_from <= review_to));

-- ═══ students: موضع الكشف الأول ═════════════════════════════════════
alter table students
  drop constraint students_initial_hifz_unit_check,
  drop constraint students_initial_hifz_check,
  add constraint students_initial_hifz_unit_fkey foreign key (initial_hifz_unit) references position_units (code),
  add constraint students_initial_hifz_shape check (
    (initial_hifz_unit is null and initial_hifz_from is null and initial_hifz_to is null) or
    (initial_hifz_unit is not null and initial_hifz_from >= 1 and initial_hifz_from <= initial_hifz_to));

-- ═══ الحد الأعلى لكل وحدة من الجدول المرجعي ═══════════════════════════
create function position_within_unit(unit text, to_n smallint) returns boolean language sql stable as $$
  select unit is null or to_n <= (select max_n from position_units where code = unit)
$$;

create function check_record_positions() returns trigger language plpgsql as $$
begin
  if not position_within_unit(new.hifz_unit, new.hifz_to) or not position_within_unit(new.review_unit, new.review_to) then
    raise exception 'الموضع خارج حدود وحدته' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger weekly_records_positions before insert or update on weekly_records
  for each row execute function check_record_positions();

create function check_student_position() returns trigger language plpgsql as $$
begin
  if not position_within_unit(new.initial_hifz_unit, new.initial_hifz_to) then
    raise exception 'الموضع خارج حدود وحدته' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger students_position before insert or update on students
  for each row execute function check_student_position();
