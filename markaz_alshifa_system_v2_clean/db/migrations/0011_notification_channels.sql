-- 0011: قنوات الإشعار قابلة للإضافة (ADR-0017، مقترح؛ يبني على ADR-0007).
--   - الصندوق الداخلي يبقى المرجع (ADR-0007). والقنوات (Web Push اليوم، والبريد إن قُرر) تُسلَّم بعد نجاح المعاملة.
--   - نوع الإشعار لم يعد قيداً ثابتاً: أُعيدت كتابته في ثلاثة ترحيلات (0003، 0004، 0008)، فصار كل نوع جديد ترحيلاً.
--   - سجل التسليم لكل قناة: ما أُرسل وما فشل، فيُعاد إرسال الفاشل دون إعادة الحدث.
-- لا يُمسّ أي سجل. البريد لا يعمل حتى يُضبط مزوّده (قرار مفتوح، انظر docs/).

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_format check (kind ~ '^[a-z][a-z_]{2,40}$');

-- مرجع الحدث بدل استخراجه من dedupe_key بـ split_part (كانت لوحة المتابعة تقرأ الفرع والأسبوع من نص المفتاح)
alter table notifications
  add column ref_branch_id smallint references branches (id),
  add column ref_week      date;
create index notifications_reminder_idx on notifications (kind, ref_week) where ref_week is not null;
update notifications
   set ref_branch_id = split_part(dedupe_key, ':', 2)::smallint, ref_week = split_part(dedupe_key, ':', 3)::date
 where kind = 'upload_reminder' and dedupe_key ~ '^remind:\d+:\d{4}-\d{2}-\d{2}:';

-- البريد الإلكتروني للحساب (الهوية). اختياري: من لا بريد له لا تصله قناة البريد.
alter table users add column email text
  check (email is null or (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));

-- تفضيل المستخدم لكل قناة. غياب الصف = الافتراضي الذي تحدده القناة نفسها.
create table notification_channel_prefs (
  user_id     integer not null references users (id),
  channel     text not null check (channel ~ '^[a-z][a-z_]{1,30}$'),
  enabled     boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, channel)
);

-- سجل التسليم (outbox): صف لكل إشعار ولكل قناة
create table notification_deliveries (
  notification_id  bigint not null references notifications (id) on delete cascade,
  channel          text not null,
  status           text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts         smallint not null default 0,
  last_error       text,
  updated_at       timestamptz not null default now(),
  primary key (notification_id, channel)
);
create index notification_deliveries_pending_idx on notification_deliveries (channel) where status = 'pending';

alter table notification_channel_prefs enable row level security;
alter table notification_deliveries enable row level security;
