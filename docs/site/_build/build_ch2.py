# يبني صفحة الفصل الثاني (تحليل المتطلبات) بالعربية والإنجليزية.
from site_kit import *

Y, N = '<span class="yes">✓</span>', '<span class="no">—</span>'

# الأذونات كما في packages/domain/src/access.ts والترحيلات 0009 و0012 و0013 و0018.
# (المفتاح، العربية، الإنجليزية، مديرة، مسؤول، مشرف، معلم)
PERMS = [
 ("week.submit", "رفع كشف الأسبوع وإدخاله دون اتصال", "Submit the week's sheet, including offline", 0,0,1,1),
 ("week.edit.request", "طلب تعديل كشف مقفل", "Request an edit to a locked sheet", 0,0,1,1),
 ("week.edit.decide", "السماح بتعديل كشف مقفل أو رفضه", "Allow or refuse an edit to a locked sheet", 1,0,0,0),
 ("students.manage", "إضافة طالب وتعديله ونقله وترتيب الدفتر", "Add, edit and move students, order the notebook", 0,1,1,1),
 ("students.directory", "دليل الحلقات لنقل الطلاب", "Circle directory for moving students", 0,1,1,1),
 ("students.roster", "رفع الكشوف الأولى للحلقات", "Upload the circles' first rosters", 0,1,0,0),
 ("monthly.decide", "اعتماد التقرير الشهري أو إعادته", "Approve or return a monthly report", 1,0,0,0),
 ("branch.launch", "بداية الفرع في النظام وإعلان تقريره رسمياً", "Set a branch's start and declare its report official", 1,0,0,0),
 ("admin.structure", "إدارة الفروع والمعلمين والحلقات", "Manage branches, teachers and circles", 0,1,0,0),
 ("admin.settings", "الإعدادات وسلّم التقدير", "Settings and the grade scale", 0,1,0,0),
 ("admin.users", "إدارة الحسابات", "Manage accounts", 0,1,0,0),
 ("access.manage", "منح الأذونات وسحبها وإدارة الأدوار", "Grant and revoke permissions, manage roles", 0,1,0,0),
 ("followup.remind", "تذكير المشرف بكشوف لم تُرفع", "Remind a supervisor about sheets not uploaded", 1,0,0,0),
 ("insights.view", "الإحصاء والمقارنات", "Statistics and comparisons", 1,0,1,1),
 ("reports.export", "تصدير التقارير إلى Excel", "Export reports to Excel", 1,0,1,1),
 ("reports.supporters", "تقرير الداعمين", "Donor report", 1,0,0,0),
 ("announcements.send", "إرسال إشعار يدوي: تعميم أو توجيه أو إنذار", "Send a manual notice: circular, instruction or warning", 1,0,1,0),
 ("announcements.all", "رؤية كل الإشعارات اليدوية ومن قرأها", "See every manual notice and who read it", 1,0,0,0),
 ("ops.view", "مراقبة النظام وسجل التدقيق", "System monitoring and the audit log", 0,1,0,0),
]

def perm_rows(lang):
    rows = []
    for key, ar, en, *r in PERMS:
        label = (ar if lang == "ar" else en)
        if key == "ops.view":
            label += "<small>" + ("في فرع المراقبة، لم يُدمج بعد" if lang == "ar" else "On the monitoring branch, not merged yet") + "</small>"
        rows.append([f"{label}<small><code>{key}</code></small>"] + [Y if x else N for x in r])
    return rows

# ───────────────────────── العربية ─────────────────────────
AR = dict(AR_BASE,
 title="تحليل المتطلبات · توثيق نظام متابعة الحلقات",
 toc=["كيف استنبطت ووثّقت","الأهداف ومقاييس النجاح","النطاق وتطوره","الأدوار والصلاحيات","متطلبات المستخدمين","المتطلبات الوظيفية","المتطلبات غير الوظيفية","قواعد العمل","النموذج المفاهيمي","المتطلبات المعمارية المهمة","تاريخ المتطلبات وطلبات التغيير","الافتراضات والمخاطر والأسئلة المفتوحة","مصفوفة التتبع"],
)

def ar_body():
    s = []
    s.append('''<p class="eyebrow">الفصل 2 · من 4 إلى 5 ديسمبر 2026، وما تغيّر بعدها</p>
<h1>تحليل المتطلبات</h1>
<p class="lead">في هذا الفصل حوّلت ما فهمته إلى ما سيُبنى: أهداف لكل منها مقياس، ونطاق بحدود واضحة، وقصص مستخدمين بمعايير قبول، وقواعد عمل تُكتب مرة واحدة. ثم ما تغيّر من ذلك وأنا أبني، ومتى تغيّر.</p>
<dl class="facts">
  <div><dt>الوثيقة المرجعية</dt><dd>متطلبات الإصدار الأول 1.0</dd></div>
  <div><dt>الاعتماد</dt><dd>المديرة، 4 ديسمبر 2026</dd></div>
  <div><dt>الحجم</dt><dd>4 أهداف · 13 قصة · 12 قراراً · 27 قاعدة</dd></div>
</dl>''')

    # 2.1
    s.append('''<h2 id="s1"><span class="n">2.1</span>كيف استنبطت ووثّقت</h2>
<div class="prose">
<p>كتبت أولاً مسودة (0.2) من الاستبيانات والتقرير الورقي. وما لم أعرفه وضعت له افتراضاً حتى لا يتوقف العمل، وأرسلت الافتراضات إلى المديرة في ورقة تحقق مستقلة، على أن يُعتمد كما هو ما لا تعدّله. وبعد ردها صارت الوثيقة الإصدار 1.0 المعتمد في 4 ديسمبر 2026.</p>
<p>وفي اليوم التالي حللت الوثيقة سطراً سطراً لأستخرج ما يؤثر في المعمارية، ووسمت كل عبارة بمصدرها حتى لا يختلط ما قالته المديرة بما استنتجته أنا:</p>
</div>
''' + table(["الوسم","معناه","مثال"], [
        [T("[مؤكد §n]"),"منصوص عليه في وثيقة المتطلبات، والرقم يشير إلى القسم","العمل دون اتصال حتى 7 أيام"],
        [T("[مستنتج]"),"نتيجة منطقية أو حسابية من نصوص مؤكدة، مع طريقة الاستنتاج","نحو 78,000 سجل أسبوعي في السنة"],
        [T("[افتراض]"),"أبني عليه مؤقتاً لأن الوثيقة لم تذكره","مستخدم واحد يكتب في أسبوع الحلقة"],
        [T("[قرار مطلوب]"),"لا يُحسم التصميم فيه دون قرار من المديرة","متى يبدأ الأسبوع؟"],
    ]) + '''<div class="prose"><p>ولكل نوع من المتطلبات بادئة ثابتة، أستعملها في الوثائق والشيفرة والاختبارات حتى أتتبع أي متطلب إلى حيث نُفّذ:</p></div>
''' + table(["المعرّف","ما يرقّمه","العدد","المصدر"], [
        ["هـ-n","أهداف الإصدار الأول ومقاييسها","4","وثيقة الإصدار الأول"],
        ["ق-nn","قصص المستخدمين","13","وثيقة الإصدار الأول"],
        ["أ-n","الإعدادات والقرارات المعتمدة","12","وثيقة الإصدار الأول"],
        ["م غ-nn","المتطلبات غير الوظيفية (ترقيمي أنا بترتيب جدولها)","11","تحليل المتطلبات"],
        ["R-n","قواعد المجال","27","تحليل المتطلبات، ثم قراراتي اللاحقة"],
        ["ج-n / س-n","أجوبة جولة الاستيضاح، والأسئلة التي بقيت مفتوحة","10 / 4","تحليل المتطلبات"],
        ["ASR-nn","المتطلبات المعمارية المهمة","15","تحليل المتطلبات"],
        ["ف-n","افتراضات معمارية أعمل بها حتى تُنقض","6","تحليل المتطلبات"],
        ["SUP / MGR / ADM","سيناريوهات كل دور","12 / 12 / 5","سيناريوهات القصص، 15 ديسمبر"],
    ]))

    # 2.2
    objs = [("توحيد بيانات المركز","done","داخل"),("الإدارة المركزية للفروع","done","داخل"),("تنظيم الحلقات","done","داخل"),("سجل متكامل للطالب","part","جزئي"),("حفظ التاريخ التعليمي ونقل الطالب","done","داخل"),("المعلمون والمشرفون","part","جزئي"),("الحضور","done","داخل"),("متابعة الحفظ","done","داخل"),("التطور التعليمي والتقييمات","part","جزئي"),("مسار الحافظين والخاتمين","part","جزئي"),("التقارير","done","داخل"),("الوثائق","vision","رؤية"),("الشفافية المالية","vision","رؤية"),("أداء المشرفين","part","جزئي"),("الإنجازات السنوية","vision","رؤية"),("تقليل الإدخال اليدوي","done","داخل"),("عدم فقدان البيانات عند الانقطاع","done","داخل"),("الصلاحيات وحماية البيانات","done","داخل"),("القرار المبني على البيانات","part","جزئي")]
    s.append('''<h2 id="s2"><span class="n">2.2</span>الأهداف ومقاييس النجاح</h2>
<div class="prose"><p>اتفقت مع المديرة على أربعة أهداف فقط، ولكل هدف وضعه اليوم ورقمه المستهدف وطريقة قياسه. وكان ردها الأول في التحقق أن العلامة الأهم للنجاح أن تعرف الحضور دون أن تسأل أحداً، فجاء ذلك أول الأهداف.</p></div>
''' + table(["الهدف","اليوم","المستهدف","كيف يُقاس","القصص"], [
        ["هـ-1 معرفة الحضور دون سؤال أحد","يصل شهرياً عبر واتساب","حضور كل حلقة في فرع التجربة مسجّل أسبوعياً، خلال 3 أشهر من بدء التجربة","نسبة الحلقات التي رفعت أسبوعها في موعده","ق-03، 04، 05، 07، 08، 09"],
        ["هـ-2 تقرير الشهر في ساعة","ساعة إلى 3 ساعات لكل فرع، ويوم لجواب داعم","تقرير المركز الشهري جاهز في ساعة أو أقل","الوقت من نهاية الشهر إلى اعتماد التقرير","ق-06، 11، 12، 13"],
        ["هـ-3 رقم واحد صحيح","لا رقم للطالب، والأعداد متضاربة","كل طالب مسجّل مرة واحدة برقم فريد، والعدد يطابق العدّ الميداني","مقارنة عدد السجل بالعدّ في نهاية التجربة","ق-01، 02، 06، 10"],
        ["هـ-4 يُستعمل دون تذكير","المشرفون يسلّمون في موعدهم بالطريقة الحالية","إدخال في الموعد 9 أسابيع من 10 دون تذكير، في حدود وقت المشرف","سجل مواعيد الرفع، وسؤال المشرف عن الوقت","ق-03، 04، 13"],
    ]) + '''<h3>أهداف الرؤية الكاملة</h3>
<div class="prose"><p>وفي وثيقة الرؤية الكاملة للمركز تسعة عشر هدفاً أوسع من الإصدار الأول. أضعها هنا حتى يعرف من يكمل العمل أين يقع الإصدار الحالي منها:</p></div>
<ol class="objs">''' + "".join(f'<li><span>{t}</span>{B(c, l)}</li>' for t, c, l in objs) + '''</ol>''')

    # 2.3
    s.append('''<h2 id="s3"><span class="n">2.3</span>النطاق وتطوره</h2>
<div class="prose"><p>حددت المديرة نطاق الإصدار الأول في استبيان الإدارة وفي جولتي 4 ديسمبر، وفصّلته في <a href="01-discovery.html#s8">القسم 1.8</a>. والنطاق لم يبق ثابتاً، فهذا ما تغيّر فيه وأنا أبني:</p></div>
''' + table(["التاريخ","التغيير","المرجع"], [
        ["7 ديسمبر","رفع الأسبوع يقفل الكشف، والتعديل بعده بطلب توافق عليه المديرة","R16، R20"],
        ["7 ديسمبر","التقرير الشهري لا يعتمده المشرف، بل تعتمده المديرة مباشرة، وتعتمد السليم منه دفعة واحدة","R21، R22"],
        ["8 ديسمبر","مشرف واحد لكل فرع، والمشرف قد يتولى أكثر من فرع","الترحيل 0006"],
        ["8 ديسمبر","الحفظ والمراجعة بدقة الآية، لا السورة وحدها","الترحيل 0007"],
        ["13 – 14 ديسمبر","التقارير لأي فترة، وحد أقصى لفترة المشرف يضبطه مسؤول النظام","R25"],
        ["13 ديسمبر","أيام الدراسة من السبت إلى الأربعاء","R26"],
        ["14 – 15 ديسمبر","إطلاق كل فرع بقرار المديرة، دون مواعيد ثابتة","R27"],
        ["17 ديسمبر","إشعارات يدوية: تعاميم وتوجيهات وإنذارات من المديرة والمشرفين، مع إثبات القراءة","الترحيل 0012"],
        ["17 ديسمبر","الإشعارات داخل النظام وعلى الجوال فقط، دون بريد أو رسائل SMS الآن","الترحيل 0011"],
        ["19 – 20 ديسمبر","المعلم مستخدم يومي: يسجّل الحضور والتسميع في يومه","الترحيلات 0013، 0014، 0016"],
        ["22 ديسمبر","مسؤول النظام يجهّز ويرفع الكشوف الأولى، والمديرة تتابع الرفع","طلبا الدمج <bdi>#36</bdi> و<bdi>#39</bdi>"],
    ]) + note("info", "أكبر هذه التغييرات دخول المعلم. كانت وثيقة الإصدار الأول تقول إنه «ليس مستخدماً بعد» حتى لا يتغير عمله في البداية. ولما صار الإصدار الثاني جاهزاً للتوسع أضفته دوراً يومياً، وشاشاته لا تذكر «الأسبوع» أبداً، بل اليوم والتاريخ فقط."))

    # 2.4
    s.append('''<h2 id="s4"><span class="n">2.4</span>الأدوار والصلاحيات</h2>
<div class="prose">
<p>في النظام اليوم أربعة أدوار، ولكل دور نطاق:</p>
<ul>
  <li><strong>المديرة:</strong> كل الفروع. تقرر وتعتمد ولا تُدخل الكشوف.</li>
  <li><strong>مسؤول النظام:</strong> الإعداد والحسابات والإعدادات. لا يعتمد التقارير، ولا تقارير له.</li>
  <li><strong>المشرف:</strong> فرعه أو فروعه فقط، ولا يرى غيرها.</li>
  <li><strong>المعلم:</strong> حلقاته فقط.</li>
</ul>
<p>والصلاحيات بيانات في جدول لا شروط في الشيفرة: لكل دور أذونات، ولمسؤول النظام أن يمنح مستخدماً بعينه إذناً أو يسحبه منه (الترحيل 0009). وكل مسار في الخادم يفحص الإذن والنطاق معاً، ولكل مسار اختبار للمسموح والممنوع.</p>
</div>
''' + table(["الإذن","المديرة","مسؤول النظام","المشرف","المعلم"], perm_rows("ar"), "matrix"))

    # 2.5
    stories = [
        ["ق-01","إعداد المركز","مسؤول النظام","الفرع يظهر لمشرفه وللإدارة فقط، وإضافة فرع تاسع لا تحتاج تعديلاً تقنياً"],
        ["ق-02","رفع الكشوف الأولى","مسؤول النظام","لكل طالب رقم فريد، وتكرار الاسم الرباعي في الفرع ينبّه ولا يُنشئ سجلاً ثانياً"],
        ["ق-03","التقرير الأسبوعي من الواجهة","المشرف","الأسبوع معبأ من سابقه، وزر «لا تغيير»، وحلقة من 20 طالباً في 3 دقائق"],
        ["ق-04","التقرير الأسبوعي بقالب Excel","المشرف","الخانات المقفلة لا تُعدَّل، وكل خطأ برقم سطره، والرفع الثاني يستبدل الأول"],
        ["ق-05","العمل مع ضعف الإنترنت","المشرف","البيانات تبقى على الجوال حتى 7 أيام وتُرسل وحدها دون تكرار"],
        ["ق-06","التوحيد والتحقق أثناء الإدخال","المديرة","لا نص حر في الحفظ، ولا غياب فوق أيام الانعقاد، و«لم ترفع» لا «صفر»"],
        ["ق-07","إشعار بكل رفع","المديرة","إشعار فيه الفرع والحلقة والأسبوع ونسبة الحضور"],
        ["ق-08","لوحة الإدارة","المديرة","لكل فرع عدد الطلاب والحضور والمنبَّه عنهم ومن لم يرفع، وتعمل بآخر بيانات محفوظة"],
        ["ق-09","تنبيه المنقطع","المشرف","تنبيه باسم الطالب وجوال ولي أمره بعد مدة الانقطاع، والمدة إعداد"],
        ["ق-10","نقل الطالب","المشرف","الرقم والسجل ينتقلان معه، ويُحفظ تاريخ النقل"],
        ["ق-11","تقرير الشهر المستنبط واعتماده","المشرف ثم المديرة","يتولد من الأسابيع دون إدخال، ويظهر فيه الأسبوع الناقص"],
        ["ق-12","تقرير الداعمين عند الطلب","المديرة","أرقام مجمّعة فقط، دون أسماء أسر ولا صور"],
        ["ق-13","مراجعة الاستثناءات قبل الرفع","المشرف","ملخص بالغائبين ومن تغيّر حفظه ومن توقف 3 أسابيع، والأخطاء"],
    ]
    s.append('''<h2 id="s5"><span class="n">2.5</span>متطلبات المستخدمين</h2>
<div class="prose"><p>كتبت كل قصة بصيغة «بصفتي... أريد... حتى...»، ومعيار قبولها بصيغة «بافتراض... عندما... فإن...». والأولوية كلها «يجب»، لأنها الحد الأدنى الذي يحقق الأهداف الأربعة. هذه قصة منها كاملة:</p></div>
<div class="story"><span class="id">ق-03 · يخدم هـ-1 وهـ-4</span>
<p class="as">بصفتي مشرف فرع، أريد إعداد التقرير الأسبوعي لكل حلقة بتعديل ما تغيّر فقط، حتى أنتهي في وقت قصير دون أخطاء.</p>
<dl><dt>بافتراض</dt><dd>حلقة من 20 طالباً</dd>
<dt>عندما</dt><dd>يفتح المشرف أسبوعاً جديداً</dd>
<dt>فإن</dt><dd>كل طالب يظهر معبأً من أسبوعه السابق: الغياب والعذر صفر، و«من» الحفظ يبدأ مما انتهى إليه، والتقدير كما كان. وزر «لا تغيير» ينسخ الأسبوع السابق للطالب أو للحلقة كلها، والطلاب بترتيب الدفتر الورقي، وتُعدّ الحلقة في 3 دقائق أو أقل.</dd></dl></div>
<div class="prose"><p>والقصص الثلاث عشرة مختصرة:</p></div>
''' + table(["رقم","القصة","الدور","معيار القبول باختصار"], stories) + '''
<h3>السيناريوهات التشغيلية</h3>
<div class="prose"><p>بعد أن صار النظام يعمل، كتبت في 15 ديسمبر سيناريو لكل ما يفعله كل دور، خطوة بخطوة وبحالاته الاستثنائية: 12 للمشرف، و12 للمديرة، و5 لمسؤول النظام، ثم وثيقة تحدد مسؤولية النظام في كل خطوة منها. وبعد دخول المعلم كتبت قصصاً للنسخة الثانية وحدها، منها الحضور اليومي.</p>
<ul>
  <li><a href="../02-requirements/role-story-scenarios.md">سيناريوهات القصص لكل دور</a></li>
  <li><a href="../02-requirements/system-responsibilities.md">مسؤوليات النظام وعملياته</a></li>
  <li><a href="../02-requirements/user-stories.md">قصص المستخدمين للإصدار الثاني</a></li>
</ul></div>''')

    # 2.6
    s.append('''<h2 id="s6"><span class="n">2.6</span>المتطلبات الوظيفية</h2>
<div class="prose"><p>جمعت المتطلبات الوظيفية بالمجال لا بالقصة، لأن المجال هو ما صار وحدة في الشيفرة بعد ذلك:</p></div>
''' + table(["المجال","ما يفعله النظام","المرجع","الوحدة في الخادم"], [
        ["الإعداد","الفروع والحلقات والمعلمون والحسابات، وأيام الانعقاد لكل حلقة","ق-01، أ-2","organization، identity"],
        ["الطلاب والنقل","رقم فريد، وكشف التكرار، والنقل مع السجل، والحالات الخمس دون حذف","ق-02، ق-10، R1–R4","students"],
        ["الإدخال الأسبوعي","كشف معبأ من سابقه، وتحقق لحظة الإدخال، وعمل دون اتصال، والرفع يقفل","ق-03–06، ق-13، R5–R12، R16","weekly"],
        ["التسجيل اليومي","المعلم يسجّل الحضور والتسميع في يومه","الإصدار الثاني","daily"],
        ["الشهري والاعتماد","تقرير مستنبط، تعتمده المديرة أو تعيده، واعتماد دفعي للسليم","ق-11، R13، R21، R22","monthly"],
        ["التقارير والإحصاء","لوحة لكل فرع، وتقارير لأي فترة، وتقرير الداعمين","ق-08، ق-12، R23–R25","insights"],
        ["الإشعارات","إشعار بكل رفع، وتنبيه المنقطع، والإشعارات اليدوية","ق-07، ق-09","notifications"],
        ["Excel والطباعة","قالب أسبوعي ذهاباً وإياباً، وتصدير كل تقرير بتصميم رسمي واحد","ق-04، ASR-10","weekly، students، insights"],
        ["الإطلاق والصلاحيات","إطلاق الفروع، والأذونات بحسب الدور والنطاق","R27، ASR-06","organization، access"],
    ]) + '''<div class="prose"><p>وفي وثيقة الرؤية الكاملة 110 متطلبات وظيفية (FR-001 إلى FR-110) تغطي المركز كله. أعود إليها حين يتسع النطاق، ولا أعدّها متطلبات للإصدار الحالي.</p></div>''')

    # 2.7
    s.append('''<h2 id="s7"><span class="n">2.7</span>المتطلبات غير الوظيفية</h2>
<div class="prose"><p>لم ترقّم وثيقة الإصدار الأول هذه المتطلبات، فرقّمتها بترتيب جدولها للتتبع فقط:</p></div>
''' + table(["رقم","المتطلب","المعيار","السبب"], [
        ["م غ-01","العمل دون اتصال","الإدخال يعمل دون إنترنت، ويحفظ حتى 7 أيام، ويُرسل تلقائياً دون تكرار","الإنترنت ضعيف جداً، والكهرباء تنقطع"],
        ["م غ-02","استهلاك البيانات","رفع أسبوع حلقة لا يتجاوز بضع مئات من الكيلوبايت","كلفة باقات الإنترنت"],
        ["م غ-03","الأجهزة","جوال أندرويد للمشرفين، ومتصفح حاسوب أو جوال للإدارة","المشرفون يستعملون جوالات ذكية"],
        ["م غ-04","السرعة والسهولة","حلقة من 20 طالباً في 3 دقائق أو أقل، بالاختيار لا بالكتابة، وواجهة عربية كاملة","وقت المشرف ساعة إلى ساعتين أسبوعياً"],
        ["م غ-05","التعلم","جلسة واحدة لا تتجاوز ساعتين","لا أحد يُحسن الحاسوب اليوم"],
        ["م غ-06","الصلاحيات والخصوصية","المشرف يرى فروعه فقط، ولا أسماء أسر ولا صور في تقرير الداعمين","قرار المديرة في حماية الطالبات والأسر"],
        ["م غ-07","حفظ البيانات","نسخة احتياطية يومية، ولا يُحذف سجل طالب بل تتغير حالته","الكشوف سجل يجب ألا يضيع"],
        ["م غ-08","الكلفة","تجهيز أقل من 500 دولار، وتشغيل 20 – 50 دولاراً شهرياً","ميزانية المركز"],
        ["م غ-09","التوسع","فروع وحلقات دون تعديل تقني، و1,500 طالب على الأقل","الفروع تزيد"],
        ["م غ-10","مرونة الإعدادات","أيام الانعقاد، ومدة الانقطاع، وسلّم التقدير، والقوائم، من شاشة الإعدادات دون برمجة","سياسات الإدارة تتغير"],
        ["م غ-11","ممارسات تسهيل الإدخال","ملزمة للواجهة ولقالب Excel معاً","توفير وقت المشرف ومنع الأخطاء"],
    ]))

    # 2.8
    lock = flow([("", "مسودة", "تُحفظ على الجوال"),("sys", "مرفوع ومقفل", "عرض وطباعة فقط"),("ext", "طلب تعديل", "يحدد المشرف موضع الخطأ"),("data", "قرار المديرة", "تسمح برفعة واحدة أو ترفض")])
    launch = flow([("", "لم يبدأ", "لا يُحسب في شيء"),("ext", "بدأ والمقارنة جارية", "التقرير القديم يُرسل بجانب النظام"),("data", "رسمي", "تقرير النظام وحده")])
    s.append('''<h2 id="s8"><span class="n">2.8</span>قواعد العمل</h2>
<div class="prose"><p>القواعد هي قلب النظام، فكتبتها مرة واحدة في حزمة مشتركة (<code>packages/domain</code>) تستعملها الواجهة دون اتصال والخادم وقراءة Excel. وهذه أهمها:</p></div>
<h3>صيغة الحفظ والمراجعة</h3>
<div class="prose"><p>كان المعلمون يكتبون الحفظ بأربع طرق مختلفة. فوحّدتها في صيغة واحدة: الوحدة (سورة أو جزء)، ثم «من» و«إلى». وفي السورة الواحدة يكون «من» مساوياً لـ«إلى». وتستوعب هذه الصيغة كل ما كان يُكتب:</p></div>
''' + table(["ما يكتبه المعلم اليوم","الوحدة","من","إلى"], [
        ["الروم (حفظ)","سورة","الروم","الروم"],["من الملك إلى القلم (حفظ)","سورة","الملك","القلم"],["سورة طه (مراجعة)","سورة","طه","طه"],["الجزء الثاني (مراجعة)","جزء","2","2"],["مراجعة 15 جزءاً","جزء","1","15"],
    ]) + '''<div class="prose"><p>ولكل طالب اتجاه حفظ (من البقرة أو من الناس)، ويُقاس تراجع الحفظ باتجاهه (R8). وفي 8 ديسمبر صارت الصيغة بدقة الآية.</p></div>
<h3>المنقطع</h3>
<div class="prose"><p>المنقطع من غاب كل أيام الانعقاد دون عذر عدداً من الأسابيع المتتالية، والعدد إعداد قيمته الأولية 4 (R11). والعذر يقطع التتابع، والأسبوع غير المرفوع لا يزيده ولا يقطعه.</p></div>
<h3>الأسبوع الدراسي</h3>
<div class="prose"><p>يبدأ الأسبوع السبت، وينتسب إلى الشهر الذي يقع فيه سبته (R17). وأيام الدراسة من السبت إلى الأربعاء، فيُعرض الأسبوع هكذا: «من السبت 12/12/2026 إلى الأربعاء 16/12/2026» (R26).</p></div>
<h3>قفل الأسبوع وطلب التعديل</h3>
<div class="prose"><p>رفع الأسبوع هو اعتماد المشرف له، فيُقفل الكشف لحظة رفعه (R16). وإن وجد المشرف خطأً بعد ذلك طلب التعديل وحدد موضعه، فيصل المديرة إشعار. إن سمحت فُتح الكشف لرفعة واحدة ثم أُقفل، وإن رفضت بقي كما هو (R20).</p></div>
''' + fig(lock, "مخطط 2-1", "دورة حياة كشف الأسبوع.") + '''
<h3>فترات التقارير</h3>
<div class="prose"><p>زمن العمل ثابت وزمن العرض حر (R25). رفع الأسبوع واعتماد الشهر وحدتان ثابتتان، أما التقارير فتُعرض وتُطبع لأي فترة: هذا الأسبوع، وهذا الشهر، وآخر 3 أشهر، ومن تاريخ إلى تاريخ. والفترة تتحول إلى أسابيع كاملة، ولا تشمل المستقبل. وللمشرف حد أقصى للفترة يضبطه مسؤول النظام.</p></div>
<h3>إطلاق الفروع</h3>
<div class="prose"><p>يدخل الفرع النظام بقرار المديرة، لا بموعد ثابت (R27). تختار له أي سبت، وتغيّره أو تؤجله متى شاءت، بشرط ألا تقع البداية بعد أسبوع رُفع للفرع. وقبل البداية لا يُحسب الفرع في اللوحة ولا في التقارير. وتبقى المقارنة بالتقرير القديم جارية حتى تعلن المديرة أن تقرير النظام هو الرسمي.</p></div>
''' + fig(launch, "مخطط 2-2", "مراحل الفرع الثلاث في بطاقة واحدة عند المديرة. ولها أن تعيده مرحلة."))

    # 2.9
    e1 = flow([("sys","المشرف",""),("","الفرع","أسبوع الإطلاق والحالة"),("","الحلقة","المعلم وأيام الانعقاد"),("data","الطالب","رقم فريد وحالة")], ["1:n","1:n","1:n"])
    e2 = flow([("","الحلقة",""),("","كشف الأسبوع","مسودة أو مرفوع"),("data","السجل الأسبوعي","غياب وعذر وحفظ ومراجعة وتقدير"),("ext","التقرير الشهري","مستنبط، ثم معتمد")], ["1:n","1:n","n:1"])
    s.append('''<h2 id="s9"><span class="n">2.9</span>النموذج المفاهيمي</h2>
<div class="prose"><p>بنيت الكيانات على التقرير الورقي نفسه، ثم أصلحت ما كان ينقصه: رقم للطالب، وصيغة للحفظ، وتفريق للعذر، وسنة الميلاد بدل العمر لأن العمر يتغير (أ-6).</p></div>
''' + fig(e1 + '<div style="height:18px"></div>' + e2, "مخطط 2-3", "الكيانات الأساسية وعلاقاتها. سجل الحفظ يتبع رقم الطالب لا الحلقة، فينتقل معه (R3).") + '''
<div class="prose"><p>وفي الإصدار الثاني أُضيف حول هذه النواة: الأدوار والأذونات، والحضور والتسميع اليومي، وطلبات التعديل، والإشعارات اليدوية، وسجل التدقيق. أفصّل الجداول الأربعة والثلاثين في الفصل الثالث.</p></div>''')

    # 2.10
    s.append('''<h2 id="s10"><span class="n">2.10</span>المتطلبات المعمارية المهمة</h2>
<div class="prose"><p>من بين كل المتطلبات استخرجت خمسة عشر متطلباً يفرض كل منها قراراً معمارياً. وخلاصتي منها أن النظام صغير الحجم وكبير القيود: سبعة مستخدمين ونحو 1,500 طالب، لكن الإدخال يعمل أسبوعاً دون اتصال على جوال أندرويد، بكلفة 20 – 50 دولاراً في الشهر. <strong>القيود هي التي تحكم المعمارية، لا حجم البيانات.</strong></p></div>
''' + table(["رقم","المتطلب","أثره في المعمارية","الأولوية"], [
        ["ASR-01","الإدخال دون اتصال حتى 7 أيام، ثم مزامنة دون تكرار","تخزين دائم على الجوال، وطابور إرسال، ومفاتيح منع التكرار","حرج"],
        ["ASR-02","رفع أسبوع الحلقة ببضع مئات من الكيلوبايت","حجم حزمة التطبيق، وصيغة النقل","حرج"],
        ["ASR-03","تجهيز أقل من 500 دولار، وتشغيل 20 – 50 دولاراً","نوع الاستضافة، وتجنب الترخيص المدفوع","حرج"],
        ["ASR-04","جوال أندرويد للمشرف، ومتصفح للإدارة، وعربية RTL","نوع العميل: PWA أو تطبيق أصلي","حرج"],
        ["ASR-05","قواعد تحقق واحدة للواجهة وExcel والخادم","كتالوج قواعد مشترك يعمل في الطرفين","عالٍ"],
        ["ASR-06","صلاحيات بحسب الدور ونطاق الفرع","تفويض مركزي، وتصفية في الاستعلام","عالٍ"],
        ["ASR-07","تقرير الداعمين أرقام مجمّعة فقط","التقرير يُبنى من مجمّعات لا من سجلات","عالٍ"],
        ["ASR-08","نسخ يومي، وحذف منطقي، وأثر الاعتماد","النسخ والاستعادة، وسجل التدقيق","عالٍ"],
        ["ASR-09","إعدادات تتغير دون برمجة","الإعدادات بيانات، وحفظ قيمتها عبر الزمن","عالٍ"],
        ["ASR-10","قالب Excel ذهاباً وإياباً","توليد Excel وتحليله في الخادم","عالٍ"],
        ["ASR-11","تقارير مستنبطة مع اعتماد وإرجاع، وPDF عربي","محرك تجميع، وحالات الاعتماد","عالٍ"],
        ["ASR-12","إشعارات داخل النظام","صندوق إشعارات، وWeb Push","متوسط"],
        ["ASR-13","اللوحة تعمل بآخر بيانات محفوظة","تخزين مؤقت للقراءة","متوسط"],
        ["ASR-14","تشغيل وصيانة بمسؤول تقني واحد","أقل عدد من الأجزاء المتحركة","عالٍ"],
        ["ASR-15","ترحيل البيانات القديمة دون تخمين","مسار استيراد بحالة «بانتظار الحل»","متوسط"],
    ]) + '''<div class="prose"><p>ومن هذه المتطلبات خرجت القرارات المعمارية التي أشرحها في الفصل الثالث. التفصيل الكامل في <a href="../02-requirements/requirements-analysis.md">تحليل المتطلبات</a>.</p></div>''')

    # 2.11
    hist = flow([("", "المسودة 0.2", "افتراضات تنتظر التحقق"),("data", "الإصدار 1.0", "4 ديسمبر، معتمد"),("sys", "التحليل والاستيضاح", "5 ديسمبر"),("", "قرارات البناء", "7 – 22 ديسمبر")])
    s.append('''<h2 id="s11"><span class="n">2.11</span>تاريخ المتطلبات وطلبات التغيير</h2>
''' + fig(hist, "مخطط 2-4", "كيف تطورت وثيقة المتطلبات.") + '''
<h3>من المسودة 0.2 إلى الإصدار 1.0</h3>
<div class="prose"><p>قارنت النسختين، فوجدت الفرق كله في الافتراضات التي أرسلتها للتحقق. ثبّتت المديرة بعضها وحوّلت بعضها إلى إعدادات:</p></div>
''' + table(["البند","في المسودة 0.2","في الإصدار 1.0"], [
        ["أيام الانعقاد (أ-2)","تُحدَّد عند إعداد الحلقة، لأننا لم نعرف عددها","إعداد تضبطه الإدارة"],
        ["مدة الانقطاع (أ-7)","أربعة أسابيع متتالية، ترجمةً لـ«شهر غياب»","إعداد قيمته الأولية أربعة أسابيع"],
        ["فرع السرور (أ-11)","جزء من الفروع لا فرع جديد، لأنه لم يرد في توزيع المشرفين","هو فرع بني جعفر نفسه، وأكدته المديرة"],
        ["مرونة الإعدادات","غير موجودة","متطلب غير وظيفي جديد (م غ-10)"],
        ["الحالة","تنتظر تأكيد المديرة","معتمدة"],
    ]) + '''<h3>طلبات الإدارة</h3>
<div class="prose"><p>وبعد أن رأت الإدارة النظام أرسلت خمسة طلبات تعديل:</p></div>
''' + table(["#","الطلب","ما فعلته","الحالة"], [
        ["1","إضافة العمر في تقرير الطلاب الجماعي","عمود العمر محسوباً من سنة الميلاد",B("done","منفّذ")],
        ["2","المراجعة مثل الحفظ: أكثر من سورة، من أين إلى أين","الحفظ والمراجعة كلاهما من سورة وآية إلى سورة وآية (8 – 9 ديسمبر)",B("done","منفّذ")],
        ["3","سلّم التقدير: ممتاز، جيد جداً، جيد، مقبول","الترحيل 0017: «متوسط» صار «مقبول»، وأُضيف «ممتاز»، وأُوقف «ضعيف» دون حذف",B("done","منفّذ")],
        ["4","نسخ ملفات Excel، وتسمية الحلقات بأسماء المعلمات","لم أحسم معناه بعد مع الإدارة",B("need","قرار مطلوب")],
        ["5","جدول المعلمين يملأ الشاشة، والاسم ثنائي على الشاشة ورباعي في الطباعة","الاسم المختصر على الشاشات، ولم أتحقق من الطباعة",B("part","جزئي")],
    ]) + note("warn", "طلب سلّم التقدير خالف وثيقة الإصدار الأول (جيد جداً، جيد، متوسط، ضعيف). طبّقت الطلب لأنه أحدث، ولم أحذف القيم القديمة حتى تبقى السجلات السابقة صحيحة."))

    # 2.12
    s.append('''<h2 id="s12"><span class="n">2.12</span>الافتراضات والمخاطر والأسئلة المفتوحة</h2>
<h3>افتراضات أعمل بها حتى تُنقض</h3>
''' + table(["رقم","الافتراض","ينقضه"], [
        ["ف-1","يكتب في أسبوع الحلقة مستخدم واحد، فالتعارض في المزامنة نادر","أن يعدّل غيره الأسبوع نفسه"],
        ["ف-2","التحقق في الخادم هو المرجع، والتحقق في الواجهة لتجربة المستخدم","—"],
        ["ف-3","كل الأوقات بتوقيت المركز وحده","تعدد المناطق الزمنية"],
        ["ف-4","لا تكامل مع أنظمة خارجية: لا واتساب ولا SMS ولا موقع المركز","—"],
        ["ف-5","تقرير الداعمين ملف يُرسل خارج النظام، فالداعمون ليسوا مستخدمين","—"],
        ["ف-6","جوال المعلم حساس كبيانات الطلاب، ولا يظهر خارج الإدارة والمشرفين","—"],
    ]) + '''<h3>المخاطر</h3>
''' + table(["الخطر","كيف أحدّ منه"], [
        ["أن يزيد النظام عمل المشرف فيعود إلى الورق وواتساب","إدخال بالاختيار، وتعبئة من الأسبوع السابق، وقياس وقته في التجربة (هـ-4)"],
        ["انقطاع الاتصال والكهرباء","العمل دون اتصال حتى 7 أيام، واستهلاك بيانات منخفض"],
        ["أخطاء الكشوف الأولى تبقى في النظام","كشف التكرار عند الرفع، ومطابقة العدد في نهاية التجربة"],
        ["أن يمسح أندرويد تخزين تطبيق الويب فيضيع عمل لم يُرسل","طلب تخزين دائم، ويُقيَّم في قرار نوع التطبيق"],
        ["تعقيد يفوق قدرة مسؤول تقني واحد","البساطة التشغيلية معيار إلزامي في كل قرار"],
        ["الخطة المجانية للقاعدة بلا نسخ تلقائي، وتتوقف بعد أسبوع خمول","نسخ يومي خارجي أبنيه بنفسي"],
    ]) + '''<h3>الأسئلة المفتوحة</h3>
''' + table(["رقم","السؤال","الحالة"], [
        ["س-3","مقياس تقدم الحفظ في تقرير الداعمين",B("done","حُسم") + "<small>الأجزاء المكتملة (R24)</small>"],
        ["س-10","أين يُستضاف الخادم",B("done","حُسم") + "<small><bdi>Vercel</bdi>، والقاعدة على <bdi>Supabase</bdi></small>"],
        ["س-11","اللغات التي أتقنها، لاختيار التقنيات",B("done","حُسم") + "<small><bdi>TypeScript</bdi> في الطرفين (<bdi>ADR-0013</bdi>)</small>"],
        ["س-12","في أي شهر يبدأ العام الدراسي؟ وهل للمديرة حد أقصى لفترة التقرير؟",B("need","مفتوح") + "<small>أفترض: لا حد للمديرة، وحد المشرف 3 أشهر</small>"],
    ]) + '''<div class="prose"><p>وفي قاعدة «جيد فأعلى» في الإحصاء افتراض لم يُؤكد بعد: أنها النصف الأعلى من سلّم التقدير ''' + T("[افتراض]") + '''.</p></div>''')

    # 2.13
    s.append('''<h2 id="s13"><span class="n">2.13</span>مصفوفة التتبع</h2>
<div class="prose"><p>أتتبع كل هدف إلى القصص التي تحققه، ثم إلى الوحدة والجداول التي تنفذها، ثم إلى الاختبارات التي تفحصها. ربطت الاختبارات بالبحث في محتواها لا بأسمائها فقط:</p></div>
''' + table(["الهدف","القصص","الوحدة والجداول","الاختبارات"], [
        ["هـ-1 الحضور دون سؤال","ق-03، 04، 05، 07، 08، 09","weekly، notifications، insights<small><code>week_submissions</code>، <code>weekly_records</code>، <code>processed_commands</code>، <code>notifications</code></small>","<code>workflow</code>، <code>week-lock</code>، <code>excel-import</code><small>الشاشات: <code>1-supervisor</code></small>"],
        ["هـ-2 تقرير الشهر في ساعة","ق-06، 11، 12، 13","monthly، insights<small><code>monthly_reports</code></small>","<code>management</code>، <code>workflow</code><small>الشاشات: <code>2-manager</code></small>"],
        ["هـ-3 رقم واحد صحيح","ق-01، 02، 06، 10","organization، students<small><code>branches</code>، <code>circles</code>، <code>students</code>، <code>student_transfers</code></small>","<code>enrollment-and-roster</code>، <code>management</code><small>الشاشات: <code>3-admin</code>، <code>5-more-cases</code></small>"],
        ["هـ-4 يُستعمل دون تذكير","ق-03، 04، 13","weekly، insights (المتابعة والتذكير)","<code>workflow</code><small>الشاشات: <code>1-supervisor</code>، <code>4-edit-flow</code></small>"],
        ["الصلاحيات (ASR-06)","—","access<small><code>roles</code>، <code>role_permissions</code>، <code>user_permissions</code></small>","<code>routes</code>، <code>boundaries</code>، <code>auth-hardening</code>"],
        ["الحضور اليومي (الإصدار الثاني)","قصة 13 في قصص الإصدار الثاني","daily<small><code>daily_attendance</code>، <code>daily_recitations</code></small>","<code>daily</code><small>الشاشات: <code>6-teacher-daily</code></small>"],
    ]) + '''<div class="prose"><p>اختبارات الخادم في <code>apps/api/test/</code>، واختبارات الشاشات في <code>e2e/</code>، وكلها داخل <code>markaz_alshifa_system_v2_clean/</code>.</p></div>''')

    s.append(pager(AR, 2, "1 · الاستكشاف وفهم السياق", "3 · التصميم المعماري") + '''
<footer class="foot">
  <span>المصادر: <a href="../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx">وثيقة متطلبات الإصدار الأول</a> · <a href="../02-requirements/requirements-analysis.md">تحليل المتطلبات</a> · <a href="../02-requirements/role-story-scenarios.md">سيناريوهات القصص</a> · <a href="../00-sources/README.md">جرد المصادر</a></span>
  <span>الأذونات: <code>packages/domain/src/access.ts</code></span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="Requirements analysis · Halaqat Tracker Documentation",
 toc=["How I elicited and documented","Goals and success measures","Scope and how it changed","Roles and permissions","User requirements","Functional requirements","Non-functional requirements","Business rules","Conceptual model","Architecturally significant requirements","Requirements history and change requests","Assumptions, risks and open questions","Traceability matrix"],
)

def en_body():
    s = []
    s.append('''<p class="eyebrow">Chapter 2 · 4 to 5 December 2026, and what changed after</p>
<h1>Requirements analysis</h1>
<p class="lead">In this chapter I turned what I had understood into what would be built: goals that each have a measure, a scope with clear boundaries, user stories with acceptance criteria, and business rules written once. Then what changed while I was building, and when.</p>
<dl class="facts">
  <div><dt>Reference document</dt><dd>Version 1 requirements, 1.0</dd></div>
  <div><dt>Approval</dt><dd>The director, 4 December 2026</dd></div>
  <div><dt>Size</dt><dd>4 goals · 13 stories · 12 decisions · 27 rules</dd></div>
</dl>''')

    s.append('''<h2 id="s1"><span class="n">2.1</span>How I elicited and documented</h2>
<div class="prose">
<p>I first wrote a draft (0.2) from the questionnaires and the paper report. Where I didn't know something I put in an assumption so the work wouldn't stall, and sent the assumptions to the director on a separate review sheet; anything she didn't change would stand. After her answers the document became version 1.0, approved on 4 December 2026.</p>
<p>The next day I went through the document line by line to pull out what affects the architecture, and tagged every statement with its source, so what the director said never mixes with what I inferred:</p>
</div>
''' + table(["Tag","Meaning","Example"], [
        [T("[Confirmed §n]"),"Stated in the requirements document; the number is the section","Offline work for up to 7 days"],
        [T("[Inferred]"),"A logical or arithmetic result of confirmed text, with how I got there","About 78,000 weekly records a year"],
        [T("[Assumption]"),"What I build on for now because the document is silent","One user writes a circle's week"],
        [T("[Decision needed]"),"The design can't settle it without the director","When does the week start?"],
    ]) + '''<div class="prose"><p>Each kind of requirement has a fixed prefix that I use in documents, code and tests, so I can trace any requirement to where it was built. The prefixes are Arabic letters in the sources; I give them in English here:</p></div>
''' + table(["ID","What it numbers","Count","Source"], [
        ["G-n (هـ)","Version 1 goals and their measures","4","Version 1 document"],
        ["S-nn (ق)","User stories","13","Version 1 document"],
        ["D-n (أ)","Approved settings and decisions","12","Version 1 document"],
        ["NFR-nn (م غ)","Non-functional requirements (my numbering, in table order)","11","Requirements analysis"],
        ["R-n","Domain rules","27","Requirements analysis, then my later decisions"],
        ["A-n (ج) / Q-n (س)","Answers from the clarification round, and questions left open","10 / 4","Requirements analysis"],
        ["ASR-nn","Architecturally significant requirements","15","Requirements analysis"],
        ["W-n (ف)","Working architectural assumptions","6","Requirements analysis"],
        ["SUP / MGR / ADM","Scenarios per role","12 / 12 / 5","Story scenarios, 15 December"],
    ]))

    objs = [("Unify the center's data","done","In"),("Central management of branches","done","In"),("Organize circles","done","In"),("A complete student record","part","Partial"),("Keep learning history and transfers","done","In"),("Teachers and supervisors","part","Partial"),("Attendance","done","In"),("Memorization tracking","done","In"),("Learning progress and assessments","part","Partial"),("Advanced memorizers and completion","part","Partial"),("Reports","done","In"),("Documents","vision","Vision"),("Financial transparency","vision","Vision"),("Supervisor performance","part","Partial"),("Yearly achievements","vision","Vision"),("Less manual entry","done","In"),("No data lost when offline","done","In"),("Permissions and data protection","done","In"),("Data-driven decisions","part","Partial")]
    s.append('''<h2 id="s2"><span class="n">2.2</span>Goals and success measures</h2>
<div class="prose"><p>The director and I agreed on just four goals, each with where things stand today, a target and a way to measure it. Her first answer in the review was that the clearest sign of success is knowing attendance without asking anyone, so that became the first goal.</p></div>
''' + table(["Goal","Today","Target","How it's measured","Stories"], [
        ["G-1 Know attendance without asking","Arrives monthly over WhatsApp","Every circle in the pilot branch records attendance weekly, within 3 months of the pilot start","Share of circles that uploaded their week on time","S-03, 04, 05, 07, 08, 09"],
        ["G-2 The monthly report in an hour","1 to 3 hours per branch, and a day to answer a donor","The center's monthly report ready in an hour or less","Time from month end to report approval","S-06, 11, 12, 13"],
        ["G-3 One correct number","No student ID, conflicting counts","Each student recorded once with a unique ID, matching the field count","Record count against the field count at the pilot's end","S-01, 02, 06, 10"],
        ["G-4 Used without reminders","Supervisors deliver on time the current way","On-time entry 9 weeks out of 10 without reminders, within the supervisor's time","Upload time log, and asking the supervisor about time spent","S-03, 04, 13"],
    ]) + '''<h3>Goals of the full vision</h3>
<div class="prose"><p>The center's full vision document has nineteen objectives, wider than version 1. I list them so whoever continues the work knows where the current version stands:</p></div>
<ol class="objs">''' + "".join(f'<li><span>{t}</span>{B(c, l)}</li>' for t, c, l in objs) + '''</ol>''')

    s.append('''<h2 id="s3"><span class="n">2.3</span>Scope and how it changed</h2>
<div class="prose"><p>The director set version 1's scope in the management questionnaire and the two rounds on 4 December; I detail it in <a href="01-discovery.html#s8">section 1.8</a>. The scope didn't stay fixed. This is what changed while I was building:</p></div>
''' + table(["Date","Change","Reference"], [
        ["7 Dec","Uploading a week locks the sheet; editing after that needs a request the director approves","R16, R20"],
        ["7 Dec","The supervisor no longer approves the monthly report; the director approves it directly, and the clean ones in one batch","R21, R22"],
        ["8 Dec","One supervisor per branch; a supervisor may cover several branches","Migration 0006"],
        ["8 Dec","Memorization and review down to the ayah, not just the surah","Migration 0007"],
        ["13–14 Dec","Reports for any period, with a maximum period for supervisors set by the system admin","R25"],
        ["13 Dec","School days are Saturday to Wednesday","R26"],
        ["14–15 Dec","Each branch goes live when the director decides, with no fixed dates","R27"],
        ["17 Dec","Manual notices: circulars, instructions and warnings from the director and supervisors, with read receipts","Migration 0012"],
        ["17 Dec","Notifications stay in the app and on the phone only, no email or SMS for now","Migration 0011"],
        ["19–20 Dec","The teacher becomes a daily user, recording attendance and recitation for the day","Migrations 0013, 0014, 0016"],
        ["22 Dec","The system admin sets up and uploads the first rosters; the director follows the uploads","PRs #36, #39"],
    ]) + note("info", "The biggest change is the teacher. The version 1 document said teachers were “not users yet” so their work wouldn't change at the start. Once version 2 was ready to grow, I added them as a daily role. Their screens never mention “week”, only the day and the date."))

    s.append('''<h2 id="s4"><span class="n">2.4</span>Roles and permissions</h2>
<div class="prose">
<p>The system has four roles today, each with a scope:</p>
<ul>
  <li><strong>Director:</strong> all branches. Decides and approves; doesn't enter sheets.</li>
  <li><strong>System admin:</strong> setup, accounts and settings. Doesn't approve reports and has no reports.</li>
  <li><strong>Supervisor:</strong> their own branch or branches only, nothing else.</li>
  <li><strong>Teacher:</strong> their own circles only.</li>
</ul>
<p>Permissions are data in a table, not conditions in the code: each role has permissions, and the system admin can grant a permission to a specific user or revoke it (migration 0009). Every server route checks both the permission and the scope, and every route has a test for what is allowed and what is refused.</p>
</div>
''' + table(["Permission","Director","System admin","Supervisor","Teacher"], perm_rows("en"), "matrix"))

    stories = [
        ["S-01","Set up the center","System admin","A branch shows only to its supervisor and management; adding a ninth branch needs no code change"],
        ["S-02","Upload the first rosters","System admin","Each student gets a unique ID; a repeated four-part name in a branch warns instead of creating a second record"],
        ["S-03","Weekly report in the app","Supervisor","The week is prefilled from the last one, a “no change” button, a circle of 20 in 3 minutes"],
        ["S-04","Weekly report via Excel","Supervisor","Locked cells can't change, each error shows its row, a second upload replaces the first"],
        ["S-05","Working on weak internet","Supervisor","Data stays on the phone for up to 7 days and syncs on its own without duplicates"],
        ["S-06","Unify and validate during entry","Director","No free text for memorization, no absence above meeting days, “not uploaded” instead of “zero”"],
        ["S-07","A notification on every upload","Director","A notification with branch, circle, week and attendance rate"],
        ["S-08","Management dashboard","Director","Per branch: students, attendance, flagged students, who hasn't uploaded; works on the last saved data"],
        ["S-09","Dropout alert","Supervisor","An alert with the student's name and guardian's phone after the dropout period, which is a setting"],
        ["S-10","Move a student","Supervisor","The ID and record move with the student, and the transfer date is kept"],
        ["S-11","Derived monthly report and approval","Supervisor, then director","Generated from the weeks with no entry; a missing week is shown"],
        ["S-12","Donor report on request","Director","Aggregated numbers only, no family names and no photos"],
        ["S-13","Review exceptions before upload","Supervisor","A summary of absences, changed memorization, no progress for 3 weeks, and errors"],
    ]
    s.append('''<h2 id="s5"><span class="n">2.5</span>User requirements</h2>
<div class="prose"><p>I wrote each story as “As a… I want… so that…”, and its acceptance criteria as “Given… when… then…”. All are “must”, because together they are the minimum that meets the four goals. Here is one in full:</p></div>
<div class="story"><span class="id">S-03 · serves G-1 and G-4</span>
<p class="as">As a branch supervisor, I want to prepare each circle's weekly report by changing only what changed, so that I finish quickly and without mistakes.</p>
<dl><dt>Given</dt><dd>a circle of 20 students</dd>
<dt>When</dt><dd>the supervisor opens a new week</dd>
<dt>Then</dt><dd>each student appears prefilled from the previous week: absence and excuse at zero, memorization “from” starting where it ended, the grade unchanged. A “no change” button copies last week for one student or the whole circle, students follow the paper notebook's order, and the circle is done in 3 minutes or less.</dd></dl></div>
<div class="prose"><p>The thirteen stories in short:</p></div>
''' + table(["ID","Story","Role","Acceptance in short"], stories) + '''
<h3>Operational scenarios</h3>
<div class="prose"><p>Once the system was running, on 15 December I wrote a scenario for everything each role does, step by step with its edge cases: 12 for the supervisor, 12 for the director, 5 for the system admin, then a document setting out what the system is responsible for in each step. After the teacher joined, I wrote stories for version 2 alone, including daily attendance. All three are in Arabic:</p>
<ul>
  <li><a href="../../02-requirements/role-story-scenarios.md">Story scenarios per role</a></li>
  <li><a href="../../02-requirements/system-responsibilities.md">System responsibilities and operations</a></li>
  <li><a href="../../02-requirements/user-stories.md">User stories for version 2</a></li>
</ul></div>''')

    s.append('''<h2 id="s6"><span class="n">2.6</span>Functional requirements</h2>
<div class="prose"><p>I grouped the functional requirements by area rather than by story, because the area is what later became a module in the code:</p></div>
''' + table(["Area","What the system does","Reference","Server module"], [
        ["Setup","Branches, circles, teachers, accounts, and meeting days per circle","S-01, D-2","organization, identity"],
        ["Students and transfers","Unique ID, duplicate detection, moving with the record, five statuses with no deletion","S-02, S-10, R1–R4","students"],
        ["Weekly entry","A sheet prefilled from the last one, validation while typing, offline work, upload locks","S-03–06, S-13, R5–R12, R16","weekly"],
        ["Daily recording","The teacher records attendance and recitation for the day","Version 2","daily"],
        ["Monthly and approval","A derived report the director approves or returns, batch approval of clean ones","S-11, R13, R21, R22","monthly"],
        ["Reports and statistics","A dashboard per branch, reports for any period, the donor report","S-08, S-12, R23–R25","insights"],
        ["Notifications","On every upload, dropout alerts, manual notices","S-07, S-09","notifications"],
        ["Excel and printing","A weekly template both ways, and every report exported in one official design","S-04, ASR-10","weekly, students, insights"],
        ["Go-live and permissions","Branch go-live, permissions by role and scope","R27, ASR-06","organization, access"],
    ]) + '''<div class="prose"><p>The full vision document has 110 functional requirements (FR-001 to FR-110) covering the whole center. I go back to them when the scope grows; they are not requirements of the current version.</p></div>''')

    s.append('''<h2 id="s7"><span class="n">2.7</span>Non-functional requirements</h2>
<div class="prose"><p>The version 1 document didn't number these, so I numbered them in table order for tracing only:</p></div>
''' + table(["ID","Requirement","Criterion","Reason"], [
        ["NFR-01","Offline work","Entry works without internet, keeps up to 7 days, and syncs automatically without duplicates","Very weak internet, and power cuts"],
        ["NFR-02","Data usage","Uploading a circle's week stays within a few hundred kilobytes","Cost of mobile data"],
        ["NFR-03","Devices","Android phone for supervisors, a computer or phone browser for management","Supervisors use smartphones"],
        ["NFR-04","Speed and ease","A circle of 20 in 3 minutes or less, by picking not typing, fully Arabic UI","A supervisor has one to two hours a week"],
        ["NFR-05","Learning","One session of at most two hours","Nobody is comfortable with a computer today"],
        ["NFR-06","Permissions and privacy","A supervisor sees only their branches; no family names or photos in the donor report","The director's decision to protect girls and families"],
        ["NFR-07","Data retention","A daily backup; a student record is never deleted, only its status changes","The sheets are a record that must not be lost"],
        ["NFR-08","Cost","Setup under $500, running $20–50 a month","The center's budget"],
        ["NFR-09","Growth","Branches and circles with no code change, and at least 1,500 students","Branches will grow"],
        ["NFR-10","Flexible settings","Meeting days, dropout period, grade scale and lists from a settings screen, no programming","Management's policies change"],
        ["NFR-11","Entry practices","Binding on both the app and the Excel template","Save the supervisor's time and prevent errors"],
    ]))

    lock = flow([("", "Draft", "Saved on the phone"),("sys", "Uploaded and locked", "View and print only"),("ext", "Edit request", "The supervisor marks the error"),("data", "Director's decision", "Allows one upload, or refuses")])
    launch = flow([("", "Not started", "Counted nowhere"),("ext", "Started, comparing", "The old report is sent alongside"),("data", "Official", "The system's report alone")])
    s.append('''<h2 id="s8"><span class="n">2.8</span>Business rules</h2>
<div class="prose"><p>The rules are the heart of the system, so I wrote them once in a shared package (<code>packages/domain</code>) used by the offline app, the server and the Excel reader. These are the main ones:</p></div>
<h3>Memorization and review format</h3>
<div class="prose"><p>Teachers wrote memorization in four different ways. I unified them into one format: the unit (surah or juz), then “from” and “to”. For a single surah, “from” equals “to”. The format covers everything that used to be written:</p></div>
''' + table(["What the teacher writes today","Unit","From","To"], [
        ["Ar-Rum (memorization)","Surah","Ar-Rum","Ar-Rum"],["From Al-Mulk to Al-Qalam (memorization)","Surah","Al-Mulk","Al-Qalam"],["Surah Ta-Ha (review)","Surah","Ta-Ha","Ta-Ha"],["The second juz (review)","Juz","2","2"],["Review of 15 juz","Juz","1","15"],
    ]) + '''<div class="prose"><p>Each student has a memorization direction (from Al-Baqarah or from An-Nas), and going backwards is measured in that direction (R8). On 8 December the format went down to the ayah.</p></div>
<h3>Dropouts</h3>
<div class="prose"><p>A dropout is a student absent on every meeting day without excuse for a number of consecutive weeks; the number is a setting that starts at 4 (R11). An excuse breaks the streak, and a week that wasn't uploaded neither adds to it nor breaks it.</p></div>
<h3>The school week</h3>
<div class="prose"><p>The week starts on Saturday and belongs to the month its Saturday falls in (R17). School days run Saturday to Wednesday, so a week is shown as “Saturday 12/12/2026 to Wednesday 16/12/2026” (R26).</p></div>
<h3>Week lock and edit requests</h3>
<div class="prose"><p>Uploading a week is the supervisor's approval of it, so the sheet locks the moment it's uploaded (R16). If the supervisor finds a mistake afterwards, they request an edit and mark where it is, and the director is notified. If she allows it, the sheet opens for one upload and locks again; if she refuses, it stays as it is (R20).</p></div>
''' + fig(lock, "Figure 2-1", "The life cycle of a week's sheet.") + '''
<h3>Report periods</h3>
<div class="prose"><p>Work time is fixed; viewing time is free (R25). Uploading a week and approving a month are fixed units, but reports can be shown and printed for any period: this week, this month, the last 3 months, from one date to another. A period turns into whole weeks and never includes the future. Supervisors have a maximum period set by the system admin.</p></div>
<h3>Branch go-live</h3>
<div class="prose"><p>A branch enters the system when the director decides, not on a fixed date (R27). She picks any Saturday and changes or postpones it whenever she wants, as long as the start doesn't fall after a week already uploaded for that branch. Before the start, the branch isn't counted on the dashboard or in reports. The comparison with the old report continues until the director declares the system's report official.</p></div>
''' + fig(launch, "Figure 2-2", "A branch's three stages, on one card for the director. She can move it back a stage."))

    e1 = flow([("sys","Supervisor",""),("","Branch","Go-live week and status"),("","Circle","Teacher and meeting days"),("data","Student","Unique ID and status")], ["1:n","1:n","1:n"])
    e2 = flow([("","Circle",""),("","Week sheet","Draft or uploaded"),("data","Weekly record","Absence, excuse, memorization, review, grade"),("ext","Monthly report","Derived, then approved")], ["1:n","1:n","n:1"])
    s.append('''<h2 id="s9"><span class="n">2.9</span>Conceptual model</h2>
<div class="prose"><p>I built the entities on the paper report itself, then fixed what it lacked: a student ID, a memorization format, separating excused absence, and birth year instead of age because age changes (D-6).</p></div>
''' + fig(e1 + '<div style="height:18px"></div>' + e2, "Figure 2-3", "The core entities and their relations. The memorization record follows the student's ID, not the circle, so it moves with them (R3).") + '''
<div class="prose"><p>Version 2 added around this core: roles and permissions, daily attendance and recitation, edit requests, manual notices and the audit log. I go through the thirty-four tables in chapter 3.</p></div>''')

    s.append('''<h2 id="s10"><span class="n">2.10</span>Architecturally significant requirements</h2>
<div class="prose"><p>Out of all the requirements I pulled fifteen that each force an architectural decision. My takeaway: the system is small in size and heavy in constraints. Seven users and about 1,500 students, but entry must work offline for a week on an Android phone, at $20–50 a month. <strong>The constraints drive the architecture, not the data volume.</strong></p></div>
''' + table(["ID","Requirement","Architectural impact","Priority"], [
        ["ASR-01","Offline entry for up to 7 days, then sync without duplicates","Durable storage on the phone, a send queue, idempotency keys","Critical"],
        ["ASR-02","A circle's week uploads in a few hundred kilobytes","App bundle size, transfer format","Critical"],
        ["ASR-03","Setup under $500, running $20–50","Hosting type, no paid licenses","Critical"],
        ["ASR-04","Android phone for supervisors, browser for management, Arabic RTL","Client type: PWA or native app","Critical"],
        ["ASR-05","One set of validation rules for the app, Excel and the server","A shared rules catalog that runs on both sides","High"],
        ["ASR-06","Permissions by role and branch scope","Central authorization, filtering in queries","High"],
        ["ASR-07","The donor report is aggregated numbers only","The report is built from aggregates, not records","High"],
        ["ASR-08","Daily backup, soft delete, approval trail","Backup and restore, audit log","High"],
        ["ASR-09","Settings that change without programming","Settings as data, with their values kept over time","High"],
        ["ASR-10","An Excel template both ways","Excel generation and parsing on the server","High"],
        ["ASR-11","Derived reports with approval and return, Arabic PDF","An aggregation engine, approval states","High"],
        ["ASR-12","In-app notifications","A notification inbox, Web Push","Medium"],
        ["ASR-13","The dashboard works on the last saved data","Read caching","Medium"],
        ["ASR-14","Run and maintained by one technical person","As few moving parts as possible","High"],
        ["ASR-15","Migrating old data without guessing","An import path with a “pending” state","Medium"],
    ]) + '''<div class="prose"><p>These requirements produced the architectural decisions I explain in chapter 3. The full detail is in the <a href="../../02-requirements/requirements-analysis.md">requirements analysis</a> (Arabic).</p></div>''')

    hist = flow([("", "Draft 0.2", "Assumptions awaiting review"),("data", "Version 1.0", "4 Dec, approved"),("sys", "Analysis and clarification", "5 Dec"),("", "Build decisions", "7–22 Dec")])
    s.append('''<h2 id="s11"><span class="n">2.11</span>Requirements history and change requests</h2>
''' + fig(hist, "Figure 2-4", "How the requirements document evolved.") + '''
<h3>From draft 0.2 to version 1.0</h3>
<div class="prose"><p>I compared the two versions and found the whole difference lies in the assumptions I had sent for review. The director confirmed some and turned others into settings:</p></div>
''' + table(["Item","In draft 0.2","In version 1.0"], [
        ["Meeting days (D-2)","Set when a circle is created, because we didn't know how many","A setting management controls"],
        ["Dropout period (D-7)","Four consecutive weeks, translating “a month of absence”","A setting that starts at four weeks"],
        ["Al-Surur branch (D-11)","Part of the existing branches, not a new one, since it wasn't in the supervisor list","It is the Bani Ja'far branch itself, confirmed by the director"],
        ["Flexible settings","Not there","A new non-functional requirement (NFR-10)"],
        ["Status","Awaiting the director's confirmation","Approved"],
    ]) + '''<h3>Management's change requests</h3>
<div class="prose"><p>After seeing the system, management sent five change requests:</p></div>
''' + table(["#","Request","What I did","Status"], [
        ["1","Add age to the group student report","An age column computed from the birth year",B("done","Done")],
        ["2","Review like memorization: several surahs, from where to where","Memorization and review are both from surah and ayah to surah and ayah (8–9 Dec)",B("done","Done")],
        ["3","Grade scale: excellent, very good, good, acceptable","Migration 0017: “average” became “acceptable”, “excellent” added, “weak” retired without deletion",B("done","Done")],
        ["4","Copy Excel files and name circles after the teachers","I haven't settled what this means with management yet",B("need","Decision needed")],
        ["5","Teachers table fills the screen; two-part name on screen, four-part in print","Short names on screens; I haven't checked printing",B("part","Partial")],
    ]) + note("warn", "The grade scale request contradicted the version 1 document (very good, good, average, weak). I applied the request because it is newer, and kept the old values so earlier records stay correct."))

    s.append('''<h2 id="s12"><span class="n">2.12</span>Assumptions, risks and open questions</h2>
<h3>Assumptions I work with until proven wrong</h3>
''' + table(["ID","Assumption","What would break it"], [
        ["W-1","One user writes a circle's week, so sync conflicts are rare","Someone else editing the same week"],
        ["W-2","Server validation is the authority; validation in the app is for the user's sake","—"],
        ["W-3","All times are in the center's local time","Several time zones"],
        ["W-4","No integration with outside systems: no WhatsApp, no SMS, no center website","—"],
        ["W-5","The donor report is a file sent outside the system, so donors aren't users","—"],
        ["W-6","A teacher's phone number is as sensitive as student data and stays within management and supervisors","—"],
    ]) + '''<h3>Risks</h3>
''' + table(["Risk","How I limit it"], [
        ["The system adds to the supervisor's work and they go back to paper and WhatsApp","Entry by picking, prefilling from last week, measuring their time in the pilot (G-4)"],
        ["Lost connection and power","Offline work for up to 7 days, low data usage"],
        ["Errors in the first rosters stay in the system","Duplicate detection on upload, matching the count at the pilot's end"],
        ["Android clears the web app's storage and unsent work is lost","Requesting persistent storage, weighed in the client-type decision"],
        ["Complexity beyond what one technical person can handle","Operational simplicity is a required criterion in every decision"],
        ["The free database plan has no automatic backups and pauses after a week idle","A daily external backup that I build myself"],
    ]) + '''<h3>Open questions</h3>
''' + table(["ID","Question","Status"], [
        ["Q-3","How to measure memorization progress in the donor report",B("done","Settled") + "<small>Completed juz (R24)</small>"],
        ["Q-10","Where to host the server",B("done","Settled") + "<small>Vercel, with the database on Supabase</small>"],
        ["Q-11","Which languages I know, to choose the technology",B("done","Settled") + "<small>TypeScript on both sides (ADR-0013)</small>"],
        ["Q-12","Which month does the school year start? Does the director have a maximum report period?",B("need","Open") + "<small>I assume: no limit for the director, 3 months for supervisors</small>"],
    ]) + '''<div class="prose"><p>The “good or better” rule in the statistics also rests on an unconfirmed assumption: that it means the upper half of the grade scale ''' + T("[Assumption]") + '''.</p></div>''')

    s.append('''<h2 id="s13"><span class="n">2.13</span>Traceability matrix</h2>
<div class="prose"><p>I trace each goal to the stories that achieve it, then to the module and tables that implement it, then to the tests that check it. I matched tests by searching their content, not just their names:</p></div>
''' + table(["Goal","Stories","Module and tables","Tests"], [
        ["G-1 Attendance without asking","S-03, 04, 05, 07, 08, 09","weekly, notifications, insights<small><code>week_submissions</code>, <code>weekly_records</code>, <code>processed_commands</code>, <code>notifications</code></small>","<code>workflow</code>, <code>week-lock</code>, <code>excel-import</code><small>Playwright: <code>1-supervisor</code></small>"],
        ["G-2 Monthly report in an hour","S-06, 11, 12, 13","monthly, insights<small><code>monthly_reports</code></small>","<code>management</code>, <code>workflow</code><small>Playwright: <code>2-manager</code></small>"],
        ["G-3 One correct number","S-01, 02, 06, 10","organization, students<small><code>branches</code>, <code>circles</code>, <code>students</code>, <code>student_transfers</code></small>","<code>enrollment-and-roster</code>, <code>management</code><small>Playwright: <code>3-admin</code>, <code>5-more-cases</code></small>"],
        ["G-4 Used without reminders","S-03, 04, 13","weekly, insights (follow-up and reminders)","<code>workflow</code><small>Playwright: <code>1-supervisor</code>, <code>4-edit-flow</code></small>"],
        ["Permissions (ASR-06)","—","access<small><code>roles</code>, <code>role_permissions</code>, <code>user_permissions</code></small>","<code>routes</code>, <code>boundaries</code>, <code>auth-hardening</code>"],
        ["Daily attendance (version 2)","Story 13 in the version 2 stories","daily<small><code>daily_attendance</code>, <code>daily_recitations</code></small>","<code>daily</code><small>Playwright: <code>6-teacher-daily</code></small>"],
    ]) + '''<div class="prose"><p>Server tests are in <code>apps/api/test/</code> and screen tests in <code>e2e/</code>, all inside <code>markaz_alshifa_system_v2_clean/</code>.</p></div>''')

    s.append(pager(EN, 2, "1 · Discovery and context", "3 · System design") + '''
<footer class="foot">
  <span>Sources (Arabic): <a href="../../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx">version 1 requirements</a> · <a href="../../02-requirements/requirements-analysis.md">requirements analysis</a> · <a href="../../02-requirements/role-story-scenarios.md">story scenarios</a> · <a href="../../00-sources/README.md">source inventory</a></span>
  <span>Permissions: <code>packages/domain/src/access.ts</code></span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[2]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[2])]:
    write(out, page(L, 2, fn(), sprite(src)))
