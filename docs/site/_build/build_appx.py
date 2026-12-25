# يبني صفحة الملاحق بالعربية والإنجليزية: المسرد، وفهرس المخططات، وفهرس المعرّفات، والمراجع، وسجل التغييرات.
# فهرس المخططات يُستخرج من صفحات الفصول المبنية، فشغّل هذا الملف بعد build_ch1..7.
# المصادر: تحليل المتطلبات (القواعد وASR)، وسجل ADR، وقوائم الفصل الثاني، وتواريخ الوثائق في docs/.
import glob
from site_kit import *

DOCS = "../"  # من docs/site/ إلى docs/

def ar(t):
    return f'<span lang="ar" dir="rtl">{t}</span>'

def appx_h2(i, letter, title):
    return f'<h2 id="s{i}"><span class="n">{letter}</span>{title}</h2>'

# ───────────────────────── المسرد ─────────────────────────
# (العربية، الإنجليزية، المعنى بالعربية، المعنى بالإنجليزية)
GLOSS = [
 ("المركز والأدوار", "The center and its roles", [
  ("الفرع", "Branch", "قرية فيها حلقات، ولها مشرف واحد. للمركز ستة فروع", "A village with circles and one supervisor. The center has six"),
  ("الحلقة", "Circle (halaqa)", "طلاب مع معلم، وهي وحدة الكشف الأسبوعي", "Students with a teacher; the unit of the weekly sheet"),
  ("المديرة", "The director", "تدير المركز عن بُعد، وتعتمد التقارير الشهرية، وتقرر متى يبدأ كل فرع", "Runs the center remotely, approves monthly reports, and decides when each branch starts"),
  ("مسؤول النظام", "The admin", "يهيئ النظام: الفروع، والحسابات، والكشوف الأولى، والإعدادات", "Sets the system up: branches, accounts, first rosters and settings"),
  ("المشرف", "Supervisor", "يتابع فرعه، ويرفع كشف كل حلقة كل أسبوع", "Follows a branch and submits each circle's sheet every week"),
  ("المعلم", "Teacher", "يسجّل الحضور والتسميع يوماً بيوم لحلقاته، منذ الإصدار الثاني", "Records attendance and recitation day by day for their circles, since version 2"),
  ("الداعمون", "Donors", "من يموّل المركز، ويصلهم تقرير بأرقام مجمّعة فقط", "Those who fund the center; they get a report of totals only"),
 ]),
 ("الحفظ والمتابعة", "Memorization and follow-up", [
  ("الحفظ", "Memorization", "الجديد الذي يحفظه الطالب", "What the student newly memorizes"),
  ("المراجعة", "Review", "ما يعيده الطالب مما حفظ، وقد تكون «لا مراجعة»", "What the student goes back over; it can be “no review”"),
  ("التسميع", "Recitation", "ما يسمعه المعلم من الطالب في يومه، بأنواع يحددها مسؤول النظام", "What a teacher hears from a student on a given day, in types the admin sets"),
  ("موضع الحفظ", "Memorization position", "الوحدة، سورة أو جزء، من أين وإلى أين، والآيات اختيارية (ADR-0008)", "The unit (surah or juz), from where to where, with optional verses (ADR-0008)"),
  ("التقدير", "Grade", "ممتاز، جيد جداً، جيد، مقبول. ينتقل من الأسبوع السابق ما لم يُعدَّل", "Excellent, very good, good, acceptable. Carried over from the previous week unless changed"),
  ("أيام الانعقاد", "Meeting days", "أيام الحلقة في الأسبوع، ولا يتجاوزها الغياب مع العذر", "The circle's days in the week; absences plus excuses can't exceed them"),
  ("حالة الطالب", "Student status", "منتظم، منقطع، منتقل، خاتم، مغادر. الطالب لا يُحذف، بل تتغير حالته", "Regular, dropout, transferred, completed, left. A student is never deleted; the status changes"),
  ("المنقطع", "Dropout", "غائب أسابيع متتالية غياباً كاملاً دون عذر، وعددها إعداد يبدأ بأربعة", "Fully absent without excuse for consecutive weeks; the number is a setting that starts at four"),
  ("الختم", "Completing the Quran", "إكمال حفظ القرآن كله، وحالة «خاتم» للطالب", "Memorizing the whole Quran; the “completed” student status"),
 ]),
 ("الأسبوع والشهر", "The week and the month", [
  ("الأسبوع الدراسي", "Study week", "من السبت إلى الأربعاء، وينتسب إلى شهر سبته", "Saturday to Wednesday; it belongs to the month of its Saturday"),
  ("الكشف الأسبوعي", "Weekly sheet", "سجل الحلقة في أسبوع: الحضور والحفظ والمراجعة والتقدير لكل طالب", "A circle's record for a week: attendance, memorization, review and grade for each student"),
  ("الرفع", "Submit (upload)", "اعتماد المشرف للأسبوع، من الواجهة أو بقالب Excel. يُقفل الكشف لحظتها", "The supervisor's sign-off on a week, from the app or an Excel template. The sheet locks at that moment"),
  ("طلب التعديل", "Edit request", "يطلبه المشرف لكشف مقفل، فإن قبلته المديرة فُتح لرفعة واحدة", "A supervisor's request to change a locked sheet; if the director accepts, it opens for one more submission"),
  ("لم ترفع", "Not uploaded", "حال الحلقة التي لا كشف لها، ولا تُحسب «صفراً»", "A circle with no sheet; never counted as zero"),
  ("التقرير الشهري", "Monthly report", "يُستنبط من كشوف الشهر دون إدخال، وتعتمده المديرة أو تعيده", "Derived from the month's sheets with no extra entry; the director approves it or sends it back"),
  ("تقرير الداعمين", "Donor report", "أرقام مجمّعة لأي فترة، دون أسماء ولا صور", "Totals for any period, with no names and no photos"),
  ("الإشعارات اليدوية", "Manual notices", "تعاميم وتنبيهات تكتبها المديرة والمشرفون، ويرى مرسلها من قرأ", "Circulars and warnings written by the director and supervisors; the sender sees who read them"),
 ]),
 ("الإطلاق والتشغيل", "Rollout and operations", [
  ("تجربة عناقب", "The Anaqib pilot", "أول فرع يدخل النظام ببيانات حقيقية، ومدتها غير محددة", "The first branch on the system with real data; no fixed length"),
  ("بداية الفرع", "A branch's start", "سبت تختاره المديرة وتغيّره متى شاءت، ولا يقع بعد أسبوع رُفع (R27)", "A Saturday the director picks and can change, never after a submitted week (R27)"),
  ("حالات الفرع", "Branch states", "لم يبدأ، ثم المقارنة جارية، ثم رسمي", "Not started, then comparison running, then official"),
  ("الترحيل", "Migration", "ملف SQL مرقّم يغيّر بنية القاعدة، ولا يُعدَّل بعد تطبيقه", "A numbered SQL file that changes the database structure; never edited once applied"),
  ("الترحيل قبل الدمج", "Migrate before merge", "نسخة، ثم تجربة استرجاع، ثم ترحيل، ثم دمج. Vercel لا يرحّل", "Backup, restore test, migrate, then merge. Vercel never migrates"),
  ("سجل التدقيق", "Audit log", "سجل تضيف إليه كل الوحدات ولا تعدّله: من فعل ماذا ومتى", "A log every module appends to and none edits: who did what, and when"),
  ("أحداث التشغيل", "Operational events", "أعطال الخادم والكتابات المرفوضة، تبقى 90 يوماً", "Server failures and rejected writes, kept for 90 days"),
  ("البوابة", "Gate", "مرحلة فيما بقي من الإصدار، لا يُعبر ما بعدها قبل اكتمالها (الفصل 7)", "A stage in what's left of the version; nothing after it starts until it's complete (chapter 7)"),
 ]),
 ("التقنية", "Technical terms", [
  ("تطبيق ويب تقدمي (PWA)", "Progressive web app (PWA)", "موقع يُثبَّت على الجوال كتطبيق، ويعمل دون اتصال", "A website installed on the phone like an app, and working offline"),
  ("طابور الإرسال", "Send queue", "أوامر محفوظة على الجهاز في IndexedDB، تُرسل حين يعود الاتصال", "Commands saved on the device in IndexedDB, sent when the connection returns"),
  ("مفتاح عدم التكرار", "Idempotency key", "معرّف لكل أمر، فلا يُطبَّق مرتين إن أُعيد إرساله", "An ID on each command, so it isn't applied twice if resent"),
  ("الوحدة", "Module", "جزء من الخادم يملك جداوله، ولا يكتب غيره فيها. عشر وحدات (ADR-0016)", "A part of the server that owns its tables, which no other part writes to. There are ten (ADR-0016)"),
  ("المنفذ", "Port", "واجهة تفصل الوحدة عن تفصيل يتغير، كقناة الإشعار", "An interface that separates a module from a detail that changes, like a notification channel"),
  ("نقاط التوسع", "Extension points", "أربعة مواضع يُضاف فيها الجديد بملف أو بيانات: الأذونات، والأدوار، وقنوات الإشعار، ووحدات الموضع (ADR-0017)", "Four places where new things are added by a file or data: permissions, roles, notification channels and position units (ADR-0017)"),
  ("الإذن والنطاق", "Permission and scope", "الإذن يحدد ما يفعله المستخدم، والنطاق يحدد على أي فروع أو حلقات", "A permission says what a user can do; the scope says on which branches or circles"),
  ("مساحة العمل", "Workspace", "مجموعة الشاشات التي يراها الدور: مساحة المشرف، أو المديرة، أو مسؤول النظام", "The set of screens a role sees: the supervisor's, the director's or the admin's"),
  ("فحص اللياقة", "Fitness check", "اختبار يفشل إن كُسرت قاعدة معمارية، كاستيراد داخل وحدة أخرى", "A test that fails when an architecture rule is broken, like importing another module's internals"),
  ("الفحص الآلي", "CI", "عمل على GitHub يشغّل الأنواع والاختبارات والبناء على كل طلب دمج", "A GitHub job that runs type checks, tests and the build on every pull request"),
  ("PGlite", "PGlite", "PostgreSQL تعمل داخل العملية نفسها، للتطوير المحلي والاختبار", "PostgreSQL running inside the process itself, for local development and tests"),
  ("RLS", "RLS", "أمن على مستوى الصف في PostgreSQL. مفعّل على كل جدول دون سياسات، فيُغلق المفتاح العام", "Row-level security in PostgreSQL. Enabled on every table with no policies, which closes the public key"),
  ("ADR", "ADR", "سجل قرار معماري: القرار، وسياقه، وبدائله، وعواقبه", "Architecture decision record: the decision, its context, alternatives and consequences"),
  ("ASR", "ASR", "متطلب معماري مهم، أي متطلب يغيّر شكل المعمارية", "Architecturally significant requirement: one that changes the shape of the architecture"),
  ("HLD وLLD", "HLD and LLD", "التصميم عالي المستوى (المكونات والأمن)، والتصميم المفصّل (نموذج البيانات)", "High-level design (components and security), and low-level design (the data model)"),
 ]),
]

# ───────────────────────── المعرّفات ─────────────────────────
GOALS = [("هـ-1","G-1","معرفة الحضور دون سؤال أحد","Know attendance without asking anyone"),
         ("هـ-2","G-2","تقرير الشهر في ساعة","The monthly report in an hour"),
         ("هـ-3","G-3","رقم واحد صحيح","One correct number"),
         ("هـ-4","G-4","يُستعمل دون تذكير","Used without reminders")]
STORIES = [("ق-01","S-01","إعداد المركز","Set up the center"),("ق-02","S-02","رفع الكشوف الأولى","Upload the first rosters"),
           ("ق-03","S-03","التقرير الأسبوعي من الواجهة","Weekly report in the app"),("ق-04","S-04","التقرير الأسبوعي بقالب Excel","Weekly report via Excel"),
           ("ق-05","S-05","العمل مع ضعف الإنترنت","Working on weak internet"),("ق-06","S-06","التوحيد والتحقق أثناء الإدخال","Unify and validate during entry"),
           ("ق-07","S-07","إشعار بكل رفع","A notification on every upload"),("ق-08","S-08","لوحة الإدارة","Management dashboard"),
           ("ق-09","S-09","تنبيه المنقطع","Dropout alert"),("ق-10","S-10","نقل الطالب","Move a student"),
           ("ق-11","S-11","تقرير الشهر المستنبط واعتماده","Derived monthly report and approval"),("ق-12","S-12","تقرير الداعمين عند الطلب","Donor report on request"),
           ("ق-13","S-13","مراجعة الاستثناءات قبل الرفع","Review exceptions before upload")]
RULES = [
 ("R1","لكل طالب رقم فريد تلقائي، ولا يُسجَّل مرتين","Each student gets an automatic unique number and is never registered twice"),
 ("R2","تكرار الاسم الرباعي في الفرع ينبّه ولا يُنشئ سجلاً قبل التأكيد","A repeated four-part name in a branch warns, and creates nothing until confirmed"),
 ("R3","سجل الحفظ يتبع الطالب لا الحلقة، وينتقل معه","The memorization record follows the student, not the circle, and moves with them"),
 ("R4","لا يُحذف طالب، بل تتغير حالته","A student is never deleted; the status changes"),
 ("R5","الحضور = أيام الانعقاد − الغياب − العذر","Attendance = meeting days − absences − excuses"),
 ("R6","الغياب مع العذر لا يتجاوزان أيام الانعقاد","Absences plus excuses can't exceed meeting days"),
 ("R7","الحفظ والمراجعة: وحدة، ومن، وإلى، ولا نص حر","Memorization and review: a unit, a from and a to, no free text"),
 ("R8","تراجع الحفظ ينبّه، ويُقاس باتجاه حفظ الطالب","A step back in memorization warns, measured in the student's direction"),
 ("R9","الحلقة التي لم ترفع تظهر «لم ترفع» لا «صفر»","A circle that hasn't submitted shows “not uploaded”, not zero"),
 ("R10","التقدير ينتقل من الأسبوع السابق، وتقدير الشهر آخر تقدير","The grade carries over; the month's grade is the last one"),
 ("R11","المنقطع: أسابيع متتالية غياب كامل دون عذر، وعددها إعداد","Dropout: consecutive weeks fully absent without excuse; the number is a setting"),
 ("R12","رفع الأسبوع نفسه ثانية يستبدل الأول ولا يكرره","Submitting the same week again replaces the first, never duplicates it"),
 ("R13","الشهري: آخر موضع، ومجموع الغياب والعذر، وآخر تقدير، والأسبوع الناقص","Monthly: last position, total absences and excuses, last grade, any missing week"),
 ("R14","المراجعة قد تكون «لا مراجعة»","Review can be “no review”"),
 ("R15","لا خانة فارغة في السجل الأسبوعي","No empty cell in a weekly record"),
 ("R16","الرفع اعتماد المشرف، ويُقفل الكشف لحظته","Submitting is the supervisor's sign-off, and locks the sheet at once"),
 ("R17","الأسبوع يبدأ السبت، وينتسب إلى شهر سبته","The week starts on Saturday and belongs to its Saturday's month"),
 ("R18","عدد الطلاب = المنتظمون والمنقطعون فقط","The student count = regular and dropout only"),
 ("R19","أيام الانعقاد تُحفظ داخل كل سجل أسبوعي","Meeting days are stored in each weekly record"),
 ("R20","التعديل بعد الرفع بطلب، وتقرره المديرة","Changes after submitting go through a request the director decides"),
 ("R21","الشهري يُستخرج تلقائياً، وتعتمده المديرة لا المشرف","The monthly report is generated automatically and approved by the director, not the supervisor"),
 ("R22","تعتمد المديرة التقارير السليمة دفعة واحدة","The director approves sound reports in one batch"),
 ("R23","الإحصاء من الكشوف المرفوعة وحدها","Statistics come from submitted sheets only"),
 ("R24","المنقطعون في أسبوع مضى هم المنقطعون فيه، لا الآن","Dropouts in a past week are those of that week, not today's"),
 ("R25","زمن العمل ثابت، وزمن العرض حر","Work periods are fixed; reporting periods are free"),
 ("R26","أيام الدراسة من السبت إلى الأربعاء","Study days run Saturday to Wednesday"),
 ("R27","بداية كل فرع تحددها المديرة، ولا تقع بعد أسبوع رُفع","Each branch's start is set by the director, never after a submitted week"),
]
ASRS = [("01","الإدخال دون اتصال حتى 7 أيام، ثم مزامنة دون تكرار","Offline entry for up to 7 days, then sync without duplicates"),
        ("02","رفع أسبوع الحلقة ببضع مئات من الكيلوبايت","A circle's week uploads in a few hundred kilobytes"),
        ("03","تجهيز أقل من 500 دولار، وتشغيل 20 – 50 دولاراً","Setup under $500, running $20–50"),
        ("04","جوال أندرويد للمشرف، ومتصفح للإدارة، وعربية RTL","Android phone for supervisors, browser for management, Arabic RTL"),
        ("05","قواعد تحقق واحدة للواجهة وExcel والخادم","One set of validation rules for the app, Excel and the server"),
        ("06","صلاحيات بحسب الدور ونطاق الفرع","Permissions by role and branch scope"),
        ("07","تقرير الداعمين أرقام مجمّعة فقط","The donor report is aggregated numbers only"),
        ("08","نسخ يومي، وحذف منطقي، وأثر الاعتماد","Daily backup, soft delete, approval trail"),
        ("09","إعدادات تتغير دون برمجة","Settings that change without programming"),
        ("10","قالب Excel ذهاباً وإياباً","An Excel template both ways"),
        ("11","تقارير مستنبطة مع اعتماد وإرجاع، وPDF عربي","Derived reports with approval and return, Arabic PDF"),
        ("12","إشعارات داخل النظام","In-app notifications"),
        ("13","اللوحة تعمل بآخر بيانات محفوظة","The dashboard works on the last saved data"),
        ("14","تشغيل وصيانة بمسؤول تقني واحد","Run and maintained by one technical person"),
        ("15","ترحيل البيانات القديمة دون تخمين","Migrating old data without guessing")]
ADRS = [("0001","تطبيق متكامل معياري","Modular monolith"),
        ("0002","تطبيق ويب تقدمي واحد لكل الأدوار","One progressive web app for every role"),
        ("0003","طابور رفع بالأسبوع الكامل ومفتاح عدم تكرار","An upload queue of whole weeks with an idempotency key"),
        ("0004","قاعدة علائقية، PostgreSQL","Relational database, PostgreSQL"),
        ("0005","Supabase المجاني بوصفه PostgreSQL قياسية","Free Supabase, used as standard PostgreSQL"),
        ("0006","حسابات ينشئها مسؤول النظام، والتفويض في الخادم","Accounts created by the admin, authorization on the server"),
        ("0007","صندوق إشعارات داخلي، وWeb Push إضافة","An in-app inbox, with Web Push as an extra"),
        ("0008","موضع الحفظ سورة أو جزء، والآيات اختيارية","Position as surah or juz, with optional verses"),
        ("0012","Excel في الخادم، وPDF بطباعة المتصفح","Excel on the server, PDF from browser printing"),
        ("0013","TypeScript في الطرفين، وحزمة قواعد مشتركة","TypeScript on both sides, with a shared rules package"),
        ("0015","الواجهة على GitHub Pages، والخادم على Vercel","Front end on GitHub Pages, server on Vercel"),
        ("0016","حدود الوحدات تُفحص بالاختبار، ومالك واحد لكل جدول","Module boundaries checked by tests, one owner per table"),
        ("0017","أربع نقاط توسع","Four extension points")]
ADR_FILES = {os.path.basename(f)[4:8]: os.path.basename(f) for f in glob.glob(ROOT + "../03-design/ADR/ADR-*.md")}

# ───────────────────────── المراجع ─────────────────────────
# (المسار من docs/، الوصف بالعربية، الوصف بالإنجليزية)
REFS = [
 ("المصادر", "Sources", [
  ("00-sources/README.md","جرد المصادر داخل المستودع وخارجه، والتعارضات والثغرات","Inventory of sources inside and outside the repository, with conflicts and gaps"),
  ("00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx","وثيقة متطلبات الإصدار الأول، 1.0، معتمدة في 4 ديسمبر","The version 1 requirements document, 1.0, approved on 4 December"),
 ]),
 ("المتطلبات", "Requirements", [
  ("02-requirements/requirements-analysis.md","تحليل المتطلبات: القواعد، وASR، والافتراضات، والأسئلة","Requirements analysis: rules, ASRs, assumptions and questions"),
  ("02-requirements/user-stories.md","قصص المستخدمين ومعايير قبولها","User stories and their acceptance criteria"),
  ("02-requirements/role-story-scenarios.md","سيناريوهات القصص لكل دور","Story scenarios for each role"),
  ("02-requirements/system-responsibilities.md","مسؤوليات النظام لكل دور","System responsibilities per role"),
 ]),
 ("التصميم", "Design", [
  ("03-design/ADR/README.md","فهرس القرارات المعمارية","Index of architecture decisions"),
  ("03-design/HLD/03-components-as-built.md","المكونات كما بُنيت","Components as built"),
  ("03-design/HLD/07-cross-cutting-security.md","استراتيجية الأمن والحماية، وحالة الضوابط","Security and protection strategy, with the status of each control"),
  ("03-design/HLD/08-modular-monolith.md","التطبيق المتكامل المعياري وحدوده","The modular monolith and its boundaries"),
  ("03-design/LLD/02-data-model.md","نموذج البيانات","The data model"),
  ("03-design/ux/design-system.md","نظام التصميم","The design system"),
  ("03-design/ux/ux-research-and-ia.md","أبحاث الواجهات وبنية المعلومات","UX research and information architecture"),
  ("03-design/screens/","تصاميم الشاشات المختارة، لكل شاشة مجلد","The chosen screen designs, one folder per screen"),
 ]),
 ("التنفيذ والاختبار والتشغيل", "Implementation, testing and operations", [
  ("04-implementation/01-readiness-assessment.md","تقييم جاهزية الإصدار الأول لأربعة سيناريوهات توسع","Readiness of version 1 for four growth scenarios"),
  ("04-implementation/02-restructure-report.md","تقرير إعادة الهيكلة إلى الإصدار الثاني","The restructuring report for version 2"),
  ("04-implementation/03-teacher-role-handoff.md","حزمة تسليم دور المعلم: المراحل والقرارات","The teacher role handoff: stages and decisions"),
  ("05-testing/user-verification-session.md","جلسة التحقق مع المستخدمين، ولم تُجرَ","The user validation session, not yet run"),
  ("06-operations/database-switch/README.md","دليل التبديل إلى الإصدار الثاني","The switch-to-version-2 runbook"),
  ("_assets/visual-system/diagram-style-guide.md","دليل أسلوب المخططات","The diagram style guide"),
 ]),
]

# ───────────────────────── سجل التغييرات ─────────────────────────
CHANGES = [
 ("4 ديسمبر","4 December","اعتماد وثيقة متطلبات الإصدار الأول 1.0، وأول نسخة من تحليل المتطلبات","Version 1 requirements 1.0 approved, and the first requirements analysis"),
 ("5 ديسمبر","5 December","أول عشرة قرارات معمارية، ونظام التصميم، وأبحاث الواجهات","The first ten architecture decisions, the design system and the UX research"),
 ("7 ديسمبر","7 December","نموذج البيانات، ودراسة الواجهات الشاملة","The data model and the full UX study"),
 ("8 ديسمبر","8 December","ADR-0008: الآيات اختيارية في موضع الحفظ","ADR-0008: verses become optional in a memorization position"),
 ("14 ديسمبر","14 December","مراجعة المعمارية النظيفة: الحدود وحالات الاستخدام","The clean architecture review: boundaries and use cases"),
 ("15 ديسمبر","15 December","ADR-0016، ومكونات النظام، وسيناريوهات القصص ومسؤوليات كل دور","ADR-0016, the system components, and the story scenarios and responsibilities per role"),
 ("16 ديسمبر","16 December","تقييم الجاهزية لأربعة سيناريوهات توسع","The readiness assessment for four growth scenarios"),
 ("17 ديسمبر","17 December","ADR-0017، وتقرير إعادة الهيكلة، وتعديل ADR-0006","ADR-0017, the restructuring report, and an amendment to ADR-0006"),
 ("19 ديسمبر","19 December","حزمة تسليم دور المعلم، مع بدء تنفيذ دوره","The teacher role handoff, as work on the role began"),
 ("23 ديسمبر","23 December","حالة ضوابط الأمن، وتحديث دليل التبديل، وتوثيق الإصدار الثاني","Security control status, the updated switch runbook, and version 2 documentation"),
 ("24 ديسمبر","24 December","نقل كل الوثائق إلى <code>docs/</code> مرتبة بمراحل المشروع، وجرد المصادر","All documents moved into <code>docs/</code> by project phase, plus the source inventory"),
 ("25 ديسمبر","25 December","هذا الموقع: الرئيسية، والفصول السبعة، والملاحق، باللغتين","This site: the home page, seven chapters and the appendices, in both languages"),
]

def figures(lang):
    """يستخرج المخططات والأشكال من صفحات الفصول المبنية، بترتيبها."""
    base = ROOT if lang == "ar" else ROOT + "en/"
    rows = []
    for n in range(1, 8):
        page_ = WRITTEN[n]
        html = open(base + page_, encoding="utf-8").read()
        sec_id, sec_t = None, None
        for m in re.finditer(r'<h2 id="(s\d+)"><span class="n">([\d.]+)</span>(.*?)</h2>|<figure class="dia">.*?<figcaption><b>(.*?) <bdi dir="ltr">([\d-]+)</bdi></b>(.*?)</figcaption>', html, re.S):
            if m.group(1):
                sec_id, sec_t = m.group(1), f"{m.group(2)} {m.group(3)}"
            else:
                rows.append((f"<span class=\"nw\">{m.group(4)} <bdi dir=\"ltr\">{m.group(5)}</bdi></span>", m.group(6).strip(), f'<a href="{page_}#{sec_id}">{sec_t}</a>'))
    return rows

def body(lang):
    A = lang == "ar"
    s = []
    if A:
        s.append('''<p class="eyebrow">الملاحق · حالة 25 ديسمبر 2026</p>
<h1>الملاحق</h1>
<p class="lead">جمعت هنا ما أرجع إليه وأنا أقرأ أي فصل: معنى المصطلح، ومكان المخطط، وما يعنيه معرّف مثل R16 أو ADR-0017، وأين الوثيقة الأصلية، ومتى تغيّرت.</p>''')
    else:
        s.append('''<p class="eyebrow">Appendices · As of 25 December 2026</p>
<h1>Appendices</h1>
<p class="lead">This is what I reach for while reading any chapter: what a term means, where a figure is, what an identifier like R16 or ADR-0017 stands for, where the original document lives, and when it changed.</p>''')

    # أ. المسرد
    if A:
        s.append(appx_h2(1, "أ", "مسرد المصطلحات") + '<div class="prose"><p>المصطلحات كما أستعملها في الموقع والوثائق والشيفرة، ومعها مقابلها الإنجليزي في النسخة الإنجليزية من الموقع:</p></div>')
    else:
        s.append(appx_h2(1, "A", "Glossary") + '<div class="prose"><p>The terms as I use them across the site, the documents and the code, with the Arabic term used in the Arabic edition:</p></div>')
    for g_ar, g_en, items in GLOSS:
        s.append(f"<h3>{g_ar if A else g_en}</h3>")
        if A:
            s.append(table(["المصطلح", "بالإنجليزية", "معناه"], [[f"<b>{a}</b>", f'<span dir="ltr">{e}</span>', ma] for a, e, ma, me in items]))
        else:
            s.append(table(["Term", "Arabic", "Meaning"], [[f"<b>{e}</b>", ar(a), me] for a, e, ma, me in items]))

    # ب. فهرس المخططات
    figs = figures(lang)
    if A:
        s.append(appx_h2(2, "ب", "فهرس المخططات") + f'<div class="prose"><p>كل مخطط وشكل في الفصول، {len(figs)} في المجموع، مع القسم الذي يقع فيه. والمخططات مرسومة بالنص لا بالصور، فتُقرأ وتُبحث وتُترجم. أما «صورة» فتصميم شاشة:</p></div>')
        s.append(table(["الرقم", "ما يبيّنه", "القسم"], [list(r) for r in figs]))
    else:
        s.append(appx_h2(2, "B", "Index of figures") + f'<div class="prose"><p>Every figure in the chapters, {len(figs)} in all, with the section it sits in. The diagrams are drawn in text, not images, so they can be read, searched and translated. An “Image” is a screen design:</p></div>')
        s.append(table(["Number", "What it shows", "Section"], [list(r) for r in figs]))

    # ج. فهرس المعرّفات
    if A:
        s.append(appx_h2(3, "ج", "فهرس المعرّفات") + '<div class="prose"><p>المعرّفات التي تتكرر في الفصول والوثائق والاختبارات. وشرح كل بادئة في <a href="02-requirements.html#s1">القسم 2.1</a>:</p></div>')
        s.append('<h3>الأهداف (<a href="02-requirements.html#s2">القسم 2.2</a>)</h3>' + table(["المعرّف", "الهدف"], [[a, t] for a, _, t, _ in GOALS]))
        s.append('<h3>قصص المستخدمين (<a href="02-requirements.html#s5">القسم 2.5</a>)</h3>' + table(["المعرّف", "القصة"], [[a, t] for a, _, t, _ in STORIES]))
        s.append('<h3>قواعد العمل (<a href="02-requirements.html#s8">القسم 2.8</a>)</h3>' + table(["المعرّف", "القاعدة"], [[r, t] for r, t, _ in RULES]))
        s.append('<h3>المتطلبات المعمارية المهمة (<a href="02-requirements.html#s10">القسم 2.10</a>)</h3>' + table(["المعرّف", "المتطلب"], [[f"ASR-{n}", t] for n, t, _ in ASRS]))
        s.append('<h3>القرارات المعمارية (<a href="03-design.html#s3">القسم 3.3</a>)</h3>' + table(["المعرّف", "القرار"], [[f'<a href="{DOCS}03-design/ADR/{ADR_FILES[n]}">ADR-{n}</a>', t] for n, t, _ in ADRS]))
        s.append('<div class="prose"><p>والأرقام الناقصة في القرارات، من 0009 إلى 0011 و0014، لا ملف لها في المستودع.</p></div>')
    else:
        s.append(appx_h2(3, "C", "Index of identifiers") + '<div class="prose"><p>The identifiers that recur across the chapters, documents and tests. Each prefix is explained in <a href="02-requirements.html#s1">section 2.1</a>. The Arabic edition uses Arabic prefixes for goals and stories (هـ and ق); rules, ASRs and ADRs keep the same IDs in both:</p></div>')
        s.append('<h3>Goals (<a href="02-requirements.html#s2">section 2.2</a>)</h3>' + table(["ID", "Goal"], [[e, t] for _, e, _, t in GOALS]))
        s.append('<h3>User stories (<a href="02-requirements.html#s5">section 2.5</a>)</h3>' + table(["ID", "Story"], [[e, t] for _, e, _, t in STORIES]))
        s.append('<h3>Business rules (<a href="02-requirements.html#s8">section 2.8</a>)</h3>' + table(["ID", "Rule"], [[r, t] for r, _, t in RULES]))
        s.append('<h3>Architecturally significant requirements (<a href="02-requirements.html#s10">section 2.10</a>)</h3>' + table(["ID", "Requirement"], [[f"ASR-{n}", t] for n, _, t in ASRS]))
        s.append('<h3>Architecture decisions (<a href="03-design.html#s3">section 3.3</a>)</h3>' + table(["ID", "Decision"], [[f'<a href="../{DOCS}03-design/ADR/{ADR_FILES[n]}">ADR-{n}</a>', t] for n, _, t in ADRS]))
        s.append('<div class="prose"><p>The missing decision numbers, 0009 to 0011 and 0014, have no file in the repository.</p></div>')

    # د. المراجع
    pre = DOCS if A else "../" + DOCS
    if A:
        s.append(appx_h2(4, "د", "المراجع") + '<div class="prose"><p>الوثائق الأصلية في المستودع، تحت <code>docs/</code>، مرتبة بمراحل المشروع. والفصول مبنية منها، فإن اختلف الموقع عنها فالوثيقة الأحدث هي المرجع:</p></div>')
    else:
        s.append(appx_h2(4, "D", "References") + '<div class="prose"><p>The original documents in the repository, under <code>docs/</code>, ordered by project phase. All are in Arabic. The chapters are built from them, so where the site and a document differ, the more recent one wins:</p></div>')
    for g_ar, g_en, items in REFS:
        s.append(f"<h3>{g_ar if A else g_en}</h3>")
        s.append(table(["الوثيقة" if A else "Document", "ما فيها" if A else "What it covers"],
                       [[f'<a href="{pre}{p}"><code>{p.split("/", 1)[1] if p.count("/") > 1 else p}</code></a>', d_ar if A else d_en] for p, d_ar, d_en in items]))
    if A:
        s.append('<div class="prose"><p>وخارج المستودع: وثيقة الرؤية الكاملة للمركز، و«الطبيعة التعريفية والتشغيلية لمركز الشفاء»، وطلبات التعديل من إدارة المركز. ومعها كشوف المركز وصور تقاريره الورقية، وفيها بيانات حقيقية، فلا تُنقل إلى المستودع، وأصفها في الفصل الأول بأعمدتها فقط. والشيفرة نفسها في <code>markaz_alshifa_system_v2_clean/</code>، ودليلها <code>README.md</code> في جذر المستودع.</p></div>')
    else:
        s.append('<div class="prose"><p>Outside the repository: the center\'s full vision document, the description of the center and how it operates, and the change requests from the center\'s management. Alongside them are the center\'s sheets and photos of its paper reports, which hold real data. They never go into the repository, and chapter 1 describes them by their columns only. The code itself is in <code>markaz_alshifa_system_v2_clean/</code>, with its guide in the root <code>README.md</code>.</p></div>')

    # هـ. سجل التغييرات
    if A:
        s.append(appx_h2(5, "هـ", "سجل تغييرات التوثيق") + '<div class="prose"><p>متى كُتبت الوثائق الرئيسية أو تغيّرت، من تواريخها نفسها ومن سجل git. وكل التواريخ في ديسمبر 2026:</p></div>')
        s.append(table(["التاريخ", "ما تغيّر"], [[d, t] for d, _, t, _ in CHANGES]))
    else:
        s.append(appx_h2(5, "E", "Documentation changelog") + '<div class="prose"><p>When the main documents were written or changed, taken from their own dates and from git history. All dates are in December 2026:</p></div>')
        s.append(table(["Date", "What changed"], [[d, t] for _, d, _, t in CHANGES]))

    L = AR if A else EN
    s.append(pager(L, 8, "7 · الحالة وخارطة الطريق" if A else "7 · Status and roadmap", None))
    return "\n\n".join(s)

AR = dict(AR_BASE, title="الملاحق · توثيق نظام متابعة الحلقات",
          toc=["مسرد المصطلحات","فهرس المخططات","فهرس المعرّفات","المراجع","سجل تغييرات التوثيق"], tocnums=["أ","ب","ج","د","هـ"])
EN = dict(EN_BASE, title="Appendices · Halaqat Tracker Documentation",
          toc=["Glossary","Index of figures","Index of identifiers","References","Documentation changelog"], tocnums=["A","B","C","D","E"])

for L, lang, src, out in [(AR, "ar", ROOT + "index.html", ROOT + WRITTEN[8]),
                          (EN, "en", ROOT + "en/index.html", ROOT + "en/" + WRITTEN[8])]:
    write(out, page(L, 8, body(lang), sprite(src)))
