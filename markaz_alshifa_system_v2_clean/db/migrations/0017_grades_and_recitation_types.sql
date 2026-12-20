-- سلّم التقدير: ممتاز، جيد جداً، جيد، مقبول (للمعلم والمشرف). وأنواع التسميع اليومي: حفظ جديد ومراجعة.
-- لا يُحذف شيء: سجلات سابقة تشير إلى الرموز القديمة. «متوسط» يصير «مقبول»، و«ضعيف» والنوعان يتوقفان،
-- ويعيدها مسؤول النظام من الإعدادات إن أراد.
update grade_scale set label = 'مقبول', sort_order = 4 where code = 'average';
update grade_scale set is_active = false, sort_order = 5 where code = 'weak';
update grade_scale set sort_order = 3 where code = 'good';
update grade_scale set sort_order = 2 where code = 'very_good';
insert into grade_scale (code, label, sort_order) values ('excellent', 'ممتاز', 1);
update daily_recitation_types set is_active = false where code in ('consolidation', 'new_quarter');
