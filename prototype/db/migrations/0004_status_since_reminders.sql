-- أرقام الإدارة الصحيحة (الدفعة الثانية): متى تغيّرت حالة الطالب، وتذكير المشرف بالرفع.
-- لا يُحذف أي سجل.

-- ─── متى صار الطالب «خاتماً» أو «مغادراً»؟ (ق-12: الخاتمون في الفترة لا كل الخاتمين) ───
alter table students add column status_since date;
-- ما سبق: من سجل التدقيق، إن كانت آخر حالة فيه هي الحالة الآن
update students st set status_since = x.day
  from (select distinct on (entity_id) entity_id, details ->> 'status' as status, (at at time zone 'Asia/Aden')::date as day
          from audit_log where entity = 'student' and action = 'student_update' and details ? 'status'
         order by entity_id, id desc) x
 where x.entity_id = st.id::text and x.status = st.status;

create function set_status_since() returns trigger language plpgsql as $$
begin
  new.status_since := (now() at time zone 'Asia/Aden')::date;
  return new;
end $$;
create trigger students_status_since before update of status on students
  for each row when (old.status is distinct from new.status) execute function set_status_since();

-- ─── تذكير المشرف بكشوف لم تُرفع ─────────────────────────────────
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'week_submitted', 'dropout', 'monthly_submitted', 'monthly_approved', 'monthly_returned',
  'edit_requested', 'edit_allowed', 'edit_denied', 'upload_reminder'));
