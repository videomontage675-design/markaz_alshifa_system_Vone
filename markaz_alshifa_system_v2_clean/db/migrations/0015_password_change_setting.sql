-- إعداد مسؤول النظام للتحكم في تغيير كلمة المرور ذاتياً.
insert into settings (key, value)
values ('password_change_enabled', 'true')
on conflict (key) do nothing;
