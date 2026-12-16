-- مسح قاعدة النظام كلها: كل جداول التطبيق ودوالّه، في النسختين الأولى والثانية، وسجل الترحيلات.
-- ⚠ يمسح كل البيانات بلا رجعة. لا يُشغَّل إلا على قاعدة بياناتها وهمية، وبعد التأكد من اسم المشروع في Supabase.
-- بعده: «npm run db:seed» من مجلد النسخة المطلوبة يبني الجداول من جديد ويبذرها ببيانات وهمية.
-- لا يمس شيئاً خارج جداول التطبيق (أدوار Supabase وإعداداتها تبقى كما هي).

drop table if exists
  announcements, audit_log, branches, circles, grade_scale, monthly_reports,
  notification_channel_prefs, notification_deliveries, notifications, position_units,
  processed_commands, push_subscriptions, role_permissions, roles, sessions, settings,
  student_transfers, students, supervisor_branches, teachers, user_branches, user_permissions,
  users, week_edit_requests, week_submissions, weekly_records, schema_migrations
  cascade;

drop function if exists
  check_record_positions(), check_student_position(), check_supervisor_role(), check_user_branch(),
  check_week_days(), forbid_delete(), position_within_unit(text, smallint), set_status_since()
  cascade;
