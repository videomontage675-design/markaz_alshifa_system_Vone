-- الإقفال عند الرفع وطلب التعديل (R16 المعدّلة، R20)، وإلغاء اعتماد المشرف للشهري (R21).
-- لا يُحذف أي سجل: تُقفل الكشوف المرفوعة، ويُضاف جدول الطلبات.

-- ─── R16: الكشف يُقفل لحظة رفعه ─────────────────────────────────
-- ما رُفع قبل هذا الترحيل يُقفل أيضاً، إلا كشوف شهر أعادته المديرة: تبقى مفتوحة ليصححها المشرف.
update week_submissions s set locked_at = s.submitted_at
 where s.locked_at is null
   and not exists (select 1 from monthly_reports m
                    where m.circle_id = s.circle_id and m.month = to_char(s.week_start, 'YYYY-MM') and m.status = 'returned');
alter table week_submissions alter column locked_at set default now();

-- ─── R20: طلب المشرف تعديل كشف مقفل، وقرار المديرة ──────────────
-- revision: نسخة الكشف التي طُلب تعديلها. بعد إعادة الرفع تزيد النسخة، فينتهي أثر الطلب ويبقى سجله.
create table week_edit_requests (
  id             bigint generated always as identity primary key,
  submission_id  bigint   not null references week_submissions (id),
  revision       smallint not null,
  fields         text[]   not null check (cardinality(fields) > 0 and fields <@ array['hifz', 'review', 'attendance', 'grade']),
  status         text     not null default 'pending' check (status in ('pending', 'allowed', 'denied')),
  requested_by   integer  not null references users (id),
  requested_at   timestamptz not null default now(),
  decided_by     integer  references users (id),
  decided_at     timestamptz,
  check ((status = 'pending') = (decided_at is null) and (decided_at is null) = (decided_by is null))
);
-- طلب واحد معلّق لكل كشف
create unique index week_edit_requests_pending_idx on week_edit_requests (submission_id) where status = 'pending';
create index week_edit_requests_submission_idx on week_edit_requests (submission_id, id desc);

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in (
  'week_submitted', 'dropout', 'monthly_submitted', 'monthly_approved', 'monthly_returned',
  'edit_requested', 'edit_allowed', 'edit_denied'));

-- ─── R21: الشهري يُستخرج تلقائياً وتعتمده المديرة مباشرة ────────
-- ما اعتمده المشرف وينتظر المديرة يصير «بانتظار اعتمادها». وتبقى أعمدة اعتماد المشرف تاريخاً لما سبق.
update monthly_reports set status = 'draft', updated_at = now() where status = 'supervisor_approved';
alter table monthly_reports drop constraint monthly_reports_status_check;
alter table monthly_reports add constraint monthly_reports_status_check check (status in ('draft', 'approved', 'returned'));
