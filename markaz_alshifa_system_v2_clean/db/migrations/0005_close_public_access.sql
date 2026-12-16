-- إغلاق الوصول العام: لا يصل إلى البيانات إلا خادمنا (ADR-0005، ن-2).
-- Supabase يمنح المفتاح العام (anon، authenticated) كل الصلاحيات على كل جدول جديد، وتطبيقنا لا يستعمله.
-- الخادم يتصل بمالك الجداول، فلا تسري عليه الحماية ولا يتأثر. ولا يُمسّ أي سجل.

-- 1) الحماية على مستوى الصفوف بلا سياسات: لا صف لغير المالك.
-- كل جدول يُضاف في ترحيل لاحق يحتاج السطر نفسه: alter table … enable row level security
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- 2) سحب الصلاحيات مما هو موجود ومما سيُنشأ. الدوران خاصان بـ Supabase، ولا وجود لهما في PostgreSQL عادية.
do $$
declare r text;
begin
  for r in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
    execute format('revoke all on all tables in schema public from %I', r);
    execute format('revoke all on all sequences in schema public from %I', r);
    execute format('revoke all on all functions in schema public from %I', r);
    execute format('alter default privileges in schema public revoke all on tables from %I', r);
    execute format('alter default privileges in schema public revoke all on sequences from %I', r);
    execute format('alter default privileges in schema public revoke all on functions from %I', r);
  end loop;
end $$;
