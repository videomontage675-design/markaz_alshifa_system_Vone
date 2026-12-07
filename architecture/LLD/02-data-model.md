# LLD-02: نموذج البيانات

| البند | القيمة |
|---|---|
| الحالة | **مسودة م0**: الجداول الأساسية والأسبوع منفّذة في الترحيل 0001؛ والتقارير الشهرية والإشعارات تُضاف في م1 وم3 |
| المصدر القابل للتنفيذ | [prototype/db/migrations/0001_core.sql](../../prototype/db/migrations/0001_core.sql) |
| المحرك | PostgreSQL قياسية (ADR-0004، ADR-0005: ن-3، ن-4) |

> **ملاحظة على الترتيب:** كُتبت هذه الوثيقة قبل وثائق HLD التفصيلية، بقرار صاحب المشروع بدء م0. والقرارات المعمارية التي تحكمها كلها مقبولة (ADR-0001..0007، 0013، 0015).

## 1. مخطط الكيانات والعلاقات

**السؤال الذي يجيب عنه:** ما الكيانات المخزنة، وكيف يرتبط بعضها ببعض؟

```mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#F7F1E6","primaryBorderColor":"#7A5C1F","primaryTextColor":"#241A12","lineColor":"#6B5A4A","fontFamily":"IBM Plex Sans Arabic, Segoe UI, Tahoma"}}}%%
erDiagram
    branches ||--o{ circles : "يضم"
    branches ||--o{ teachers : "يعمل فيه"
    branches ||--o{ supervisor_branches : ""
    users ||--o{ supervisor_branches : "يشرف على"
    users ||--o{ sessions : "يملك"
    teachers ||--o{ circles : "يدرّس"
    circles ||--o{ students : "الحلقة الحالية"
    students ||--o{ student_transfers : "سجل النقل"
    circles ||--o{ week_submissions : "أسابيعها"
    users ||--o{ week_submissions : "رفعها"
    week_submissions ||--|{ weekly_records : "يحوي"
    week_submissions ||--o{ week_edit_requests : "طلبات تعديله"
    students ||--o{ weekly_records : "سجله الأسبوعي"
    grade_scale ||--o{ weekly_records : "التقدير"

    branches { smallint id PK; text name UK; text status }
    users { int id PK; text username UK; text role; text password_hash; bool is_active }
    supervisor_branches { int user_id PK,FK; smallint branch_id PK,FK }
    sessions { bigint id PK; int user_id FK; text token_hash UK; timestamptz expires_at; timestamptz revoked_at }
    teachers { int id PK; text full_name; text phone; smallint branch_id FK }
    circles { int id PK; smallint branch_id FK; int teacher_id FK; text name; text gender; smallint meeting_days }
    students { int id PK "الرقم الفريد من 1001"; text full_name; text name_key; text status; text memorization_direction; int circle_id FK; int notebook_order }
    student_transfers { bigint id PK; int student_id FK; int from_circle_id FK; int to_circle_id FK; date transferred_on }
    week_submissions { bigint id PK; int circle_id FK; date week_start "سبت"; smallint meeting_days; uuid idempotency_key UK; smallint revision; timestamptz locked_at }
    weekly_records { bigint submission_id PK,FK; int student_id PK,FK; date week_start; smallint absence_days; smallint excuse_days; text hifz_unit; smallint hifz_from; smallint hifz_to; text review_unit; text grade FK }
    week_edit_requests { int id PK; bigint submission_id FK; smallint revision; text fields "مواضع الخطأ"; text status; int requested_by FK; int decided_by FK }
    grade_scale { text code PK; text label; smallint sort_order }
```

الجداول المساندة غير الظاهرة في المخطط: `settings` (مفتاح وقيمة)، و`audit_log`، و`schema_migrations`.

## 2. تتبع القواعد إلى القيود

كل قاعدة مجال تُفرض في **ثلاث طبقات**: حزمة القواعد المشتركة (الجوال وExcel والخادم)، ثم قيد في القاعدة بوصفه خط الدفاع الأخير.

| القاعدة | حزمة القواعد (`packages/domain`) | القيد في القاعدة |
|---|---|---|
| R1 رقم فريد | — | `students.id` هوية تلقائية تبدأ من 1001 |
| R2 تكرار الاسم الرباعي | `nameKey()`، `isFourPartName()` | `students.name_key` مفهرس (الفحص في الخادم قبل الإدراج، م4) |
| R3 السجل يتبع الطالب | — | `weekly_records.student_id`، و`student_transfers` |
| R4 لا حذف | — | مُشغّل `students_no_delete` يرفض الحذف |
| R5 الحضور | `attendedDays()` | يُحسب ولا يُخزَّن |
| R6 الغياب + العذر ≤ الانعقاد، و«من» ≤ «إلى» | `validateWeeklyEntry()` | مُشغّل `weekly_records_days`، وقيود `check` على النطاق |
| R7 صيغة واحدة | `isValidRange()` | `hifz_unit` في (surah، juz)، والحدود 114 و30 |
| R8 التراجع باتجاه الطالب | `compareProgress()` | `regression_confirmed` يحفظ تأكيد المشرف |
| R11 المنقطع | `dropoutStreak()` | يُحسب من `weekly_records` المرفوعة |
| R12 الرفع يستبدل | — | `unique (circle_id, week_start)`، و`idempotency_key` فريد |
| R14 لا مراجعة | `review: null` | أعمدة المراجعة الثلاثة كلها فارغة أو كلها ممتلئة |
| R15 لا خانة فارغة | `HIFZ_REQUIRED` | `not null` على الحفظ |
| R16 القفل | `sheetState()` في الواجهة | `week_submissions.locked_at` قيمته الافتراضية وقت الرفع |
| R20 طلب التعديل | `EDIT_FIELDS` | `week_edit_requests`: طلب واحد معلّق لكل كشف (فهرس فريد جزئي) |
| R21 الشهري بلا اعتماد المشرف | `MonthlyStatus` | `monthly_reports.status` في (draft، approved، returned) |
| R22 اعتماد السليم دفعة واحدة | `monthlyConcerns()` في الواجهة والخادم معاً | كل تقرير في معاملته، ويُفحص من جديد قبل اعتماده |
| R23 الإحصاء | `packages/domain/src/insights.ts` | لا جدول جديد: `GET /insights` من `weekly_records`، والحساب على الجهاز |
| R24 تاريخ الحالة | — | `students.status_since` يضبطه مشغّل (trigger) عند تغيّر `status` |
| R17 الأسبوع يبدأ السبت | `weekStartOf()`، `monthOfWeek()` | `check (extract(isodow from week_start) = 6)` |
| R18 العدّ | `isCounted()` | — |
| R19 أيام الانعقاد في الأسبوع | `WeeklyContext.meetingDays` | `week_submissions.meeting_days` |

## 3. قرارات تصميم البيانات

| القرار | السبب |
|---|---|
| رقم الطالب هو المعرّف نفسه (`id`)، ويبدأ من 1001 | رقم واحد يُطبع في الكشف ويُستعمل في Excel. والبدء بأربع خانات يميزه عن الأعداد الصغيرة كالغياب |
| `week_start` مكرر في `weekly_records` | ليُفرض قيد «سجل واحد لكل طالب في كل أسبوع» مباشرة |
| `meeting_days` محفوظ في كل أسبوع | ج-13: تغيّر أيام الانعقاد لا يغيّر الأسابيع السابقة |
| الحالة نص مقيد (`check`) لا نوع تعداد (`enum`) | إضافة قيمة لاحقاً ترحيل بسيط، ويعمل عند كل المزوّدين |
| الجلسة تُخزن مجزّأة (sha256) | تسرّب القاعدة لا يكشف رموز الدخول |
| كلمات المرور بـ scrypt | مدمج في Node، ولا مكتبة خارجية |
| لا امتدادات PostgreSQL | ن-4: يعمل في Supabase وPGlite وأي مزوّد |

## 4. افتراضات في البيانات تحتاج تأكيداً

| رقم | الافتراض | القيمة الحالية |
|---|---|---|
| ف-د1 | موعد الرفع الافتراضي حتى يضبطه مسؤول النظام (ج-4) | الخميس 20:00 |
| ف-د2 | اتجاه الحفظ الافتراضي للطالب الجديد (ج-2) | من الناس |
| ف-د3 | طول الملاحظة الأقصى («نص قصير»، §8) | 200 حرف |
| ف-د4 | «من» و«إلى» بترتيب المصحف دائماً، والاتجاه يحدد حدّ التقدم | انظر `memorization.ts` |
| ف-د5 | تغيير الوحدة بين أسبوعين (سورة إلى جزء) لا يولّد تنبيه تراجع | — |
