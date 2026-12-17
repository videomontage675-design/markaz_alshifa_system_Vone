-- أسبوع إطلاق الفرع (R27): المديرة تحدد متى يبدأ كل فرع في النظام، ومتى يصبح تقريره هو الرسمي.
-- قبل أسبوع الإطلاق لا يُحسب الفرع في اللوحة ولا في التذكير ولا في التقارير الشهرية، ولا يُرفع له كشف.

alter table branches add column live_from date check (live_from is null or extract(isodow from live_from) = 6);  -- السبت
alter table branches add column official_at timestamptz;
alter table branches add column official_by integer references users (id);
alter table branches add constraint branches_official_needs_start check (official_at is null or live_from is not null);

-- فرع رُفعت له كشوف من قبل يبدأ من أول أسبوع مرفوع، فلا يختفي شيء مما رُفع.
-- والفرع الذي لم يُرفع له شيء لم يبدأ بعد، حتى تحدد المديرة موعده.
update branches b set live_from = x.first
  from (select c.branch_id, min(s.week_start) as first
          from week_submissions s join circles c on c.id = s.circle_id group by c.branch_id) x
 where x.branch_id = b.id;

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'week_submitted', 'dropout', 'monthly_submitted', 'monthly_approved', 'monthly_returned',
  'edit_requested', 'edit_allowed', 'edit_denied', 'upload_reminder',
  'branch_launch', 'branch_official'));
