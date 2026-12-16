-- 0009: الأدوار بيانات لا شيفرة، والأذونات الدقيقة لكل مستخدم، ونطاق الفروع لأي دور (ADR-0017، مقترح).
-- السلوك بعده مطابق للنسخة الأولى: الأدوار الثلاثة بأذوناتها نفسها، والمشرف واحد للفرع.
-- لا يُفقد سجل: روابط المشرفين بفروعهم تُنقل إلى user_branches قبل حذف الجدول القديم.
-- ⚠ ترحيل يحذف جدولاً: نسخة احتياطية واستعادة تجريبية قبله (قاعدة «رحّل قبل الدمج»).

-- ═══ الأدوار ═══════════════════════════════════════════════════════
create table roles (
  code            text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  label           text not null unique,
  -- هيكل الواجهة الذي يراه صاحب الدور (الأقسام والرئيسية)
  workspace       text not null check (workspace in ('supervisor', 'manager', 'admin')),
  -- all: كل الفروع. assigned: الفروع المسندة إليه في user_branches فقط (ADR-0006)
  scope           text not null check (scope in ('all', 'assigned')),
  -- الفرع لا يُسند إلا لمستخدم واحد بهذا الدور (قرار صاحب المشروع، 7 ديسمبر 2026: مشرف واحد للفرع)
  one_per_branch  boolean not null default false,
  -- الأدوار الثلاثة الأولى: لا تُحذف
  is_system       boolean not null default false,
  check (not one_per_branch or scope = 'assigned')
);

insert into roles (code, label, workspace, scope, one_per_branch, is_system) values
  ('manager',    'مديرة المركز', 'manager',    'all',      false, true),
  ('admin',      'مسؤول النظام', 'admin',      'all',      false, true),
  ('supervisor', 'مشرف الفرع',   'supervisor', 'assigned', true,  true);

-- ═══ أذونات كل دور ═════════════════════════════════════════════════
-- قائمة الأذونات نفسها في الشيفرة (packages/domain/src/access.ts)، لأن كل إذن يحرس شيفرة. هنا التوزيع فقط.
create table role_permissions (
  role        text not null references roles (code) on delete cascade,
  permission  text not null check (permission ~ '^[a-z]+(\.[a-z]+)+$'),
  primary key (role, permission)
);

-- مطابق لفحوص الأدوار في النسخة الأولى، فحصاً فحصاً (انظر المرجع بجانب كل إذن في access.ts)
insert into role_permissions (role, permission) values
  ('manager', 'week.edit.decide'), ('manager', 'monthly.decide'), ('manager', 'branch.launch'),
  ('manager', 'followup.remind'), ('manager', 'insights.view'), ('manager', 'reports.export'), ('manager', 'reports.supporters'),
  ('admin', 'students.manage'), ('admin', 'students.directory'), ('admin', 'students.roster'),
  ('admin', 'admin.structure'), ('admin', 'admin.settings'), ('admin', 'admin.users'), ('admin', 'access.manage'),
  ('supervisor', 'week.submit'), ('supervisor', 'week.edit.request'), ('supervisor', 'students.manage'),
  ('supervisor', 'students.directory'), ('supervisor', 'insights.view'), ('supervisor', 'reports.export');

-- ═══ استثناءات المستخدم: منح إذن أو سحبه دون تغيير دوره ═══════════════
create table user_permissions (
  user_id     integer not null references users (id),
  permission  text not null check (permission ~ '^[a-z]+(\.[a-z]+)+$'),
  effect      text not null check (effect in ('grant', 'revoke')),
  granted_by  integer references users (id),
  granted_at  timestamptz not null default now(),
  primary key (user_id, permission)
);

-- ═══ الدور في حساب المستخدم يصبح مرجعاً إلى جدول الأدوار ═══════════════
alter table users drop constraint users_role_check;
alter table users add constraint users_role_fkey foreign key (role) references roles (code);

-- ═══ نطاق الفروع لأي دور نطاقه assigned (كان للمشرف وحده) ═════════════
create table user_branches (
  user_id    integer  not null references users (id),
  branch_id  smallint not null references branches (id),
  primary key (user_id, branch_id)
);
create index user_branches_branch_idx on user_branches (branch_id);

insert into user_branches (user_id, branch_id) select user_id, branch_id from supervisor_branches;
drop table supervisor_branches;
drop function check_supervisor_role();

-- الإسناد لأصحاب النطاق assigned فقط، والدور الذي له «واحد للفرع» لا يُسند الفرع لاثنين منه.
create function check_user_branch() returns trigger language plpgsql as $$
declare r record;
begin
  select ro.scope, ro.one_per_branch, ro.code into r from users u join roles ro on ro.code = u.role where u.id = new.user_id;
  if r.scope <> 'assigned' then
    raise exception 'لا تُسند الفروع إلا لدور نطاقه الفروع المسندة' using errcode = 'P0001';
  end if;
  if r.one_per_branch then
    -- يُسلسل الإسنادين المتزامنين للفرع نفسه، فلا يمرّ اثنان معاً
    perform pg_advisory_xact_lock(hashtext('user_branches'), new.branch_id);
    if exists (select 1 from user_branches ub join users u on u.id = ub.user_id
                where ub.branch_id = new.branch_id and u.role = r.code and ub.user_id <> new.user_id) then
      raise exception 'user_branches_one_per_branch: لهذا الفرع صاحب دور «%» آخر', r.code using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

create trigger user_branches_check
  before insert or update on user_branches
  for each row execute function check_user_branch();

-- ADR-0005: كل جدول جديد محمي على مستوى الصفوف
alter table roles enable row level security;
alter table role_permissions enable row level security;
alter table user_permissions enable row level security;
alter table user_branches enable row level security;
