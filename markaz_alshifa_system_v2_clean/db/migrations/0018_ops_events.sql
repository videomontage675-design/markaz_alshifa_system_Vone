-- 0018: المراقبة، المرحلة 1 (HLD/07 §13). أحداث التشغيل منفصلة عن سجل التدقيق:
-- audit_log يجيب «من فعل ماذا» ويُحفظ طويلاً، وops_events يجيب «ما الذي تعطّل أو رُفض» ويُحفظ 90 يوماً.
-- لا تُحفظ فيه بيانات الطلاب: المسار، والرمز، وسياق محدود (الحلقة، الأسبوع، سبب الرفض، عدد الملاحظات).
-- لا يُمسّ أي سجل.

create table ops_events (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  -- error: عطل في الخادم (500). rejected: طلب كتابة رفضه الخادم (تحقق، أو أسبوع مقفل، أو تعارض)
  kind      text not null check (kind in ('error', 'rejected')),
  user_id   integer references users (id),
  method    text not null,
  path      text not null check (char_length(path) <= 200),
  status    smallint not null,
  code      text not null,
  message   text check (char_length(message) <= 500),
  context   jsonb
);
create index ops_events_at_idx on ops_events (at desc);

-- سجل التدقيق يُقرأ الآن بالوقت (شاشة المسؤول، وحد محاولات الدخول)
create index audit_log_at_idx on audit_log (at desc);

-- إذن جديد: رؤية المراقبة وسجل التدقيق، لمسؤول النظام
insert into role_permissions (role, permission) values ('admin', 'ops.view');

alter table ops_events enable row level security;
