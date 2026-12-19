-- 0013: دور المعلم ونطاقه على مستوى الحلقات.

alter table roles drop constraint roles_scope_check;
alter table roles add constraint roles_scope_check check (scope in ('all', 'assigned', 'circles'));

insert into roles (code, label, workspace, scope, one_per_branch, is_system)
values ('teacher', 'المعلم', 'supervisor', 'circles', false, false)
on conflict (code) do update set
  label = excluded.label,
  workspace = excluded.workspace,
  scope = excluded.scope,
  one_per_branch = excluded.one_per_branch;

insert into role_permissions (role, permission) values
  ('teacher', 'week.submit'),
  ('teacher', 'week.edit.request'),
  ('teacher', 'students.manage'),
  ('teacher', 'students.directory'),
  ('teacher', 'insights.view'),
  ('teacher', 'reports.export')
on conflict do nothing;

create table if not exists user_circles (
  user_id integer not null references users (id) on delete cascade,
  circle_id integer not null references circles (id) on delete cascade,
  primary key (user_id, circle_id)
);

create index if not exists user_circles_circle_idx on user_circles (circle_id);

create function check_user_circle() returns trigger language plpgsql as $$
declare r record;
begin
  select ro.scope into r from users u join roles ro on ro.code = u.role where u.id = new.user_id;
  if r.scope <> 'circles' then
    raise exception 'الفروع والحلقات لا تُسند إلا لدور نطاقه الحلقات' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists user_circles_check on user_circles;
create trigger user_circles_check
  before insert or update on user_circles
  for each row execute function check_user_circle();

alter table user_circles enable row level security;
