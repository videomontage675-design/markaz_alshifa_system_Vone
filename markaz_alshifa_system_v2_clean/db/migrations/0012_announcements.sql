-- 0012: الإشعارات اليدوية (قرار صاحب المشروع، 17 ديسمبر 2026): تعميم أو توجيه أو إنذار يكتبه شخص لا حدث.
-- يُحفظ الإشعار مرة في announcements، ويُكتب لكل مستلم سطر في صندوقه (notifications) مرتبط به،
-- فالقراءة هي read_at في الصندوق نفسه: لا جدول قراءة ثانٍ. ولا ردود (اتجاه واحد).
-- لا يُمسّ أي سجل.

create table announcements (
  id          bigint generated always as identity primary key,
  sender_id   integer not null references users (id),
  kind        text not null check (kind in ('circular', 'directive', 'alert', 'note', 'message', 'warning')),
  body        text not null check (char_length(body) between 1 and 1000),
  -- اختيار المرسِل كما كان (الجميع، أدوار، فروع، أشخاص): للعرض والتدقيق. المستلمون الفعليون في notifications
  target      jsonb not null,
  created_at  timestamptz not null default now()
);
create index announcements_sender_idx on announcements (sender_id, created_at desc);

alter table notifications add column announcement_id bigint references announcements (id);
create index notifications_announcement_idx on notifications (announcement_id) where announcement_id is not null;

-- صلاحيتان جديدتان: الإرسال للمديرة والمشرفين، ورؤية كل المرسَل للمديرة
insert into role_permissions (role, permission) values
  ('manager', 'announcements.send'), ('manager', 'announcements.all'), ('supervisor', 'announcements.send');

alter table announcements enable row level security;
