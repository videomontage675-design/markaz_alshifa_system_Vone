# يبني صفحة الفصل السابع (الحالة وخارطة الطريق) بالعربية والإنجليزية.
# المصادر: HLD/07 (§16)، وحزمة تسليم دور المعلم (§8 إلى §16)، وتحليل المتطلبات (§2.4)،
# و00-sources (ت-5)، ووثيقة نظام متطلبات مركز الشفاء (§5.12 إلى §5.16، خارج المستودع)، وسجل git.
from site_kit import *

def labeled(nodes, labels):
    return flow(nodes, labels).replace('class="flow"', 'class="flow labeled"')

# ───────────────────────── العربية ─────────────────────────
AR = dict(AR_BASE,
 title="الحالة وخارطة الطريق · توثيق نظام متابعة الحلقات",
 toc=["ما اكتمل","ما بقي من الإصدار الحالي","الرؤية المستقبلية"],
)

def ar_body():
    D, H, X, V = B("done", "يعمل"), B("part", "جزئي"), B("need", "لم يبدأ"), B("vision", "يُقاس في التجربة")
    s = []
    s.append('''<p class="eyebrow">الفصل 7 · حالة 25 ديسمبر 2026</p>
<h1>الحالة وخارطة الطريق</h1>
<p class="lead">أختم التوثيق بثلاثة أسئلة: ماذا يعمل اليوم، وماذا بقي قبل أن يستعمل النظامَ المعلمون والمشرفون ببيانات حقيقية، وماذا يمكن أن يأتي بعد الإصدار الحالي. وأفصل في الجواب بين ما بنيته وما ثبت أنه نافع، فالثاني لا يقيسه إلا الاستعمال.</p>
<dl class="facts">
  <div><dt>قصص الإصدار الأول</dt><dd>كلها مبنية ولها اختبارات</dd></div>
  <div><dt>الأهداف الأربعة</dt><dd>لم تُقس بعد</dd></div>
  <div><dt>قبل البيانات الحقيقية</dt><dd>خمسة ضوابط أمن لم تبدأ</dd></div>
</dl>''')

    # 7.1
    s.append('''<h2 id="s1"><span class="n">7.1</span>ما اكتمل</h2>
<div class="prose"><p>بنيت في ثلاثة أسابيع، من 5 إلى 23 ديسمبر، كل ما دخل نطاق الإصدار الأول، وزدت عليه دور المعلم ونقاط التوسع والمرحلة الأولى من المراقبة. هذا ما يعمل على النسخة المنشورة، ببيانات وهمية:</p></div>
''' + table(["المجال","ما يعمل","الدليل"], [
        ["الإعداد والحسابات","الفروع والحلقات والمعلمون، وحسابات ينشئها مسؤول النظام، وأدوار وأذونات تُعدَّل دون نشر","<code>management</code>، <code>extension-points</code>"],
        ["الطلاب","رقم فريد لكل طالب، وتنبيه بالاسم المكرر في الفرع، والنقل مع السجل، والحالات دون حذف","<code>enrollment-and-roster</code>"],
        ["الكشف الأسبوعي","من الواجهة أو بقالب Excel، معبأ من الأسبوع السابق، يعمل دون اتصال، والرفع يقفله، والتعديل بطلب","<code>workflow</code>، <code>excel-import</code>، <code>week-lock</code>"],
        ["التقرير الشهري","يتولد من الأسابيع دون إدخال، وتعتمده المديرة أو تعيده","<code>workflow</code>، <code>management</code>"],
        ["التقارير","لوحة لكل فرع، وتقارير لأي فترة، وتقرير الداعمين بأرقام مجمّعة، وتصدير PDF وExcel","<code>api</code>، اختبارات شاشات المديرة"],
        ["الإشعارات","صندوق داخلي وتنبيه على الجوال، وإشعارات يدوية يرى مرسلها من قرأ","<code>announcements</code>"],
        ["دور المعلم","المراحل 1 إلى 6: نطاقه حلقاته، والحضور والتسميع اليومي، ومسارات الحفظ، والعمل دون اتصال","<code>daily</code>، <code>ayah</code>، اختبار شاشة المعلم"],
        ["إطلاق الفروع","بداية لكل فرع تحددها المديرة، والحالات الثلاث، ومسح بيانات التجربة","<code>launch</code>، <code>pilot-reset</code>"],
        ["التشغيل","المراقبة في مرحلتها الأولى، وسجل التدقيق، وفحص آلي على كل دمج","<code>monitoring</code>، 101 تشغيل ناجح"],
    ]) + '''<div class="prose"><p>والعمود الأخير أسماء ملفات الاختبار في <code>apps/api/test/</code>. وتفصيل كل مجال في فصله: المتطلبات في <a href="02-requirements.html">الفصل 2</a>، والوحدات في <a href="03-design.html">الفصل 3</a>، ومراحل البناء في <a href="04-implementation.html">الفصل 4</a>.</p></div>
<h3>ما بُني ليس ما تحقق</h3>
<div class="prose"><p>وضعت للإصدار الأول أربعة أهداف لها مقاييس (<a href="02-requirements.html">الفصل 2</a>). كل قصة تخدمها مبنية، لكن الهدف لا يتحقق بالشيفرة. يتحقق حين يرفع المشرفون أسابيعهم فعلاً، وتعتمد المديرة الشهر فعلاً. ولم يستعمل النظام أحد غيري حتى الآن:</p></div>
''' + table(["الهدف","البناء","التحقق","كيف يُقاس"], [
        ["هـ-1 معرفة الحضور دون سؤال أحد",D,V,"نسبة الحلقات التي رفعت أسبوعها في موعده"],
        ["هـ-2 تقرير الشهر في ساعة",D,V,"الوقت من نهاية الشهر إلى اعتماد التقرير"],
        ["هـ-3 رقم واحد صحيح",D,V,"مقارنة عدد السجل بالعدّ الميداني في نهاية التجربة"],
        ["هـ-4 يُستعمل دون تذكير",D,V,"سجل مواعيد الرفع، وسؤال المشرف عن وقته"],
    ]))

    # 7.2
    s.append('''<h2 id="s2"><span class="n">7.2</span>ما بقي من الإصدار الحالي</h2>
<div class="prose"><p>رتبت الباقي في ثلاث بوابات. لا تُعبر بوابة قبل أن يكتمل ما قبلها، ولا يُحدَّد لأي منها تاريخ، فالمديرة هي من يقرر متى تبدأ الفروع (<a href="06-operations.html#s7">القسم 6.7</a>):</p></div>
''' + fig(labeled([("sys", "قبل البيانات الحقيقية", "الأمن، والنسخ، والتحقق مع المستخدمين"), ("data", "تجربة عناقب", "قياس ما لا يُقاس على جهازي"), ("ext", "البداية الموحدة", "كل الفروع ببيانات حقيقية")], ["ثم", "بنجاحها"]),
        "مخطط 7-1", "بوابات ما بقي من الإصدار الحالي. وما لا يمنع التجربة، كبقية خطة المعلم، يُبنى بجوارها.") + '''
<h3>البوابة الأولى: قبل البيانات الحقيقية</h3>
''' + table(["البند","الحالة","ما يلزم"], [
        ["النسخ المشفر اليومي، واستعادة تجريبية ناجحة",X,"نسخ آلي خارج Supabase، وإدخال سكربت النسخ إلى المستودع"],
        ["فصل حساب التشغيل عن حساب الترحيل والنسخ",X,"حساب قاعدة ثانٍ بصلاحيات أقل للخادم"],
        ["التحقق من شهادة TLS لقاعدة البيانات",X,"شهادة Supabase في الإعداد بدل قبول أي شهادة"],
        ["رؤوس الأمان وسياسة CSP",X,"رؤوس في الخادم، وسياسة في الواجهة"],
        ["<code>npm audit</code> وفحص الأسرار",X,"خطوتان في الفحص الآلي"],
        ["اختبار الممنوع لكل مسار",H,"فحص لياقة يقارن المسارات بالاختبارات"],
        ["تصدير النص الذي يشبه معادلة",H,"اختبار أن <code dir=\"ltr\">=1+1</code> يخرج نصاً"],
        ["مسؤول ثانٍ عن الحوادث",H,"اسم غيري يعرف الخطة"],
        ["جلسة التحقق مع المستخدمين",X,"تحديث أسئلتها على الشاشات الحالية، ثم إجراؤها"],
    ]) + note("risk", "هذه البوابة وحدها تمنع البيانات الحقيقية. الضوابط الخمسة الأولى في الجدول لم يبدأ منها شيء، وتفصيلها في <a href=\"03-design.html#s8\">القسم 3.8</a>.") + '''
<h3>البوابة الثانية: تجربة عناقب</h3>
<div class="prose"><p>بعض الأسئلة لا يجيب عنها اختبار على جهازي، لأنها تتعلق بجوالات المشرفين وشبكة القرية ووقت الناس. أقيسها في التجربة:</p>
<ul>
  <li>هل تبقى البيانات على جوال المشرف أسبوعاً دون اتصال، وهل يصل التنبيه إلى جواله فعلاً، وعلى Safari في iPhone خاصة.</li>
  <li>كم يستغرق رفع كشف Excel كبير على Vercel، وحد الدالة 30 ثانية.</li>
  <li>دورة كاملة: رفع، ثم طلب تعديل، ثم إعادة، ثم اعتماد الشهر، بأيدي المشرفين والمديرة لا بيدي.</li>
  <li>نقطة البداية للأهداف الأربعة: وقت المشرف في الأسبوع، ووقت تقرير الشهر، وعدد الطلاب في السجل مقابل العدّ.</li>
  <li>السجلات: أراجعها لأتأكد أن لا بيانات طلاب ظهرت فيها.</li>
</ul></div>
<h3>البوابة الثالثة: البداية الموحدة</h3>
<div class="prose"><p>أقصر البوابات، وأدواتها مبنية: نسخة جديدة وتجربة استرجاع، ثم مسح بيانات التجربة الأسبوعية بأمر <code>pilot:reset</code>، ثم تحدد المديرة البداية لكل فرع. ويبقى تقرير واتساب بجوار النظام في كل فرع حتى تعلن المديرة أن تقرير النظام هو الرسمي.</p></div>
<h3>ما يُبنى بجوار البوابات</h3>
<div class="prose"><p>هذه لا تمنع التجربة، لكنها من الإصدار الحالي. أولها بقية خطة المعلم، وكل مرحلة فيها تنتظر قراراً مني قبل أن تُكتب:</p></div>
''' + table(["المرحلة","ما تضيفه","القرار الذي تنتظره"], [
        ["7. تعديل السجلات القديمة","طلب تعديل للسجل بعد فترته، بالقيمة قبله وبعده","كم يوماً يعدّل المعلم مباشرة؟ وهل يظهر السجل اليومي في التقارير قبل الاعتماد؟"],
        ["8. تقويم الحلقة","أيام الدراسة، والعطل، ووقت الحلقة، وأثرها على الحضور","ميلادي أم هجري؟ وهل العطلة تُنقص الأيام أم تُحسب عذراً؟"],
        ["9. تهيئة الدورة","شاشة إلزامية في أول الدورة: الطلاب، وأرقام أولياء الأمور، والحفظ السابق","كلمة مرور مؤقتة للمعلم الجديد، أم رابط تفعيل؟"],
        ["10. العمليات الطلابية","إضافة الطالب ونقله وتعديل حالته من المعلم، وطابورها دون اتصال","يفعلها المعلم مباشرة، أم يطلب الموافقة؟"],
        ["11. الإشعارات والتقارير","اكتمال الحضور، والغياب المتكرر، ونسب الحضور اليومية","متى يصل إشعار الحضور؟ وهل يُرسل واتساب يدوياً أم عبر مزود مدفوع؟"],
        ["12. اختبار التكامل","الدور كله في اختبار واحد، مع انقطاع الشبكة والإرسال المتكرر","—"],
    ]) + '''<div class="prose"><p>وقراران آخران في الحزمة نفسها: هل أنواع التسميع ثابتة أم يعدّلها المسؤول، وأي مصحف يربط الصفحة بالسورة والآية. والعشرة كلها في <a href="../04-implementation/03-teacher-role-handoff.md">حزمة تسليم دور المعلم</a>.</p>
<p>وبعدها بقية ما سجّلته ديوناً في <a href="04-implementation.html#s6">القسم 4.6</a>، وأهمها ثلاثة:</p>
<ul>
  <li><strong>علاقة اليومي بالشهري:</strong> ما يسجّله المعلم كل يوم لا يصل إلى تقرير الشهر، لأن الشهر يُبنى من الكشوف الأسبوعية. هذا قرار قبل أن يكون شيفرة.</li>
  <li><strong>المراقبة، المرحلتان 2 و3:</strong> تنبيه يصل إلى المسؤول، وفحص حياة من خارج النظام، ومؤقت للكشوف الناقصة.</li>
  <li><strong>المزامنة:</strong> تحميل ما تغيّر منذ آخر مرة بدل كل البيانات، قبل أن يكبر المركز على باقات الجوال.</li>
</ul></div>''')

    # 7.3
    s.append('''<h2 id="s3"><span class="n">7.3</span>الرؤية المستقبلية</h2>
<div class="prose"><p>قبل الإصدار الأول كتبت وثيقة الرؤية الكاملة للمركز، وهي أوسع بكثير مما بنيت. وحين حددت نطاق الإصدار الأول أخرجت منها أشياء كثيرة (<a href="01-discovery.html#s8">القسم 1.8</a>)، وقررت ألا أضيف لها نقاط توسع خاصة، وأن يكفي أن يبقى التصميم معيارياً حتى لا يمنعها لاحقاً. أجمع هنا أربعة منها، هي أقرب ما في الوثيقة إلى عمل المركز اليومي. وكلها رؤية لا متطلبات: لم يعتمد أحد منها شيئاً، ولم يُبنَ لها شيء إلا حالة واحدة أذكرها في أول بند.</p></div>
<h3>مشرف الحافظين ودورة الختم</h3>
<div class="prose"><p>للطلاب القريبين من الختم في المركز مسار خاص يشرف عليه مشرف الحافظين. والطالب لا يصير خاتماً لأنه وصل إلى آخر المصحف، بل حين يُتحقق من حفظه ويُعتمد. وتريد الوثيقة أن تُعدّ الخاتمين في التقرير السنوي من هذا الاعتماد وحده:</p></div>
''' + fig(labeled([("ext", "عادي أو متقدم", "في حلقته"), ("sys", "قريب من الختم", "بإشراف مشرف الحافظين"), ("sys", "أكمل الحفظ", "ينتظر التحقق"), ("data", "خاتم معتمد", "يدخل الإحصاء")], ["", "", "التحقق"]),
        "مخطط 7-2", "دورة الختم كما في وثيقة الرؤية الكاملة، مختصرة من ست حالات إلى أربع.") + '''
<div class="prose"><p>وهذا أقرب البنود الأربعة إلى ما بنيت. في النظام اليوم حالة «خاتم» للطالب، تُختار من بطاقته مباشرة، بلا مرحلة قبلها ولا تحقق ولا اعتماد. ومنها يَعُدّ تقرير الداعمين من ختموا في الفترة، فالعدد يصح بقدر ما يصح الاختيار. والأدوار بيانات منذ ADR-0017، وقد دخل المعلم بالطريقة نفسها: صف في جدول الأدوار، ونطاقه حلقاته. ومشرف الحافظين مثله، ونطاقه حلقة الحافظين. وموضع الحفظ محفوظ لكل طالب، فيستطيع النظام أن يقترح «قريب من الختم». أما الاعتماد فقرار إنسان، يحتاج حالة جديدة للطالب مع من اعتمدها ومتى.</p></div>
<h3>الدورات والأنشطة</h3>
<div class="prose"><p>سجل لكل دورة أو برنامج: الاسم، والنوع، والتاريخ، والمدة، والهدف، والفئة، والمدرب، والمشاركون، والنتائج. والغرض أن تعرف الإدارة ما نُفّذ في أي فترة، وأن يدخل في الإنجازات السنوية. ويناسبه في تصميمي وحدة جديدة تملك جداولها، وتصل إلى الطلاب والمعلمين من واجهة وحدتهم العامة لا من جداولها (ADR-0016).</p></div>
<h3>الوثائق</h3>
<div class="prose"><p>وثائق المركز اليوم ورق وصور في واتساب. ووثيقة الرؤية تريد كل مستند ملفاً أو صورة أو بيانات مكتوبة، مربوطاً بطالب أو معلم أو فرع أو حلقة أو تقرير. وهذا يحتاج ما ليس في النظام أصلاً: تخزين ملفات. والمتصفح لا يتصل بـ Supabase، فكل ملف يمر بالخادم، ولدالة Vercel حد لحجم الطلب. ثم إن الصور أخرجتها من الإصدار الأول عمداً لأنها أكثر البيانات حساسية. فقبله قرار معماري جديد، لا شاشة جديدة.</p></div>
<h3>الرواتب</h3>
<div class="prose"><p>اليوم يرسل المسؤول المالي مبلغاً إجمالياً إلى المشرف، فيوزعه على معلمي فرعه، ولا سجل مركزياً. والوثيقة تريد لكل موظف: الراتب المستحق، والدفعة، والخصم إن وُجد، وحالة الصرف، وتاريخها كله، دون أن يُشترط تأكيد المعلم لاستلامه الآن. وهي بيانات مالية عن أشخاص، فلا أبدأها قبل أن تكتمل ضوابط البوابة الأولى كلها، وبإذن خاص لا يملكه إلا من تحدده المديرة.</p></div>
''' + table(["البند","ما في التصميم اليوم","ما يحتاجه","ترتيبي المقترح"], [
        ["مشرف الحافظين","الأدوار بيانات، وموضع الحفظ، وحالة «خاتم»","مراحل الختم واعتمادها","الأول"],
        ["الدورات","حدود الوحدات وواجهاتها العامة","وحدة جديدة وجداولها","الثاني"],
        ["الوثائق","لا شيء","تخزين ملفات، وقرار في طريق رفعها","بعد قرار معماري"],
        ["الرواتب","الأذونات لكل مستخدم","وحدة مالية، وضوابط الأمن كاملة","الأخير"],
    ]) + note("info", "الترتيب في العمود الأخير رأيي، لا قرار. ولا يبدأ أي بند منها قبل أن تنجح تجربة عناقب ويثبت أن الإصدار الحالي يحقق أهدافه الأربعة، فإن لم يستعمل المشرفون الكشف الأسبوعي فلن يستعملوا ما بعده."))

    s.append(pager(AR, 7, "6 · النشر والتشغيل", "الملاحق") + '''
<footer class="foot">
  <span>المصادر: <a href="../03-design/HLD/07-cross-cutting-security.md">استراتيجية الأمن والحماية</a> · <a href="../04-implementation/03-teacher-role-handoff.md">حزمة تسليم دور المعلم</a> · <a href="../02-requirements/requirements-analysis.md">تحليل المتطلبات</a> · <a href="../00-sources/README.md">جرد المصادر</a> · وثيقة الرؤية الكاملة للمركز (خارج المستودع)</span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="Status and roadmap · Halaqat Tracker Documentation",
 toc=["What's done","What's left in this version","The future vision"],
)

def en_body():
    D, H, X, V = B("done", "Works"), B("part", "Partial"), B("need", "Not started"), B("vision", "Measured in the pilot")
    s = []
    s.append('''<p class="eyebrow">Chapter 7 · As of 25 December 2026</p>
<h1>Status and roadmap</h1>
<p class="lead">I close the documentation with three questions: what works today, what's left before teachers and supervisors use the system with real data, and what could come after the current version. Throughout, I keep what I've built apart from what has proven useful, because only real use can measure the second.</p>
<dl class="facts">
  <div><dt>Version 1 stories</dt><dd>All built, all tested</dd></div>
  <div><dt>The four objectives</dt><dd>Not measured yet</dd></div>
  <div><dt>Before real data</dt><dd>Five security controls not started</dd></div>
</dl>''')

    # 7.1
    s.append('''<h2 id="s1"><span class="n">7.1</span>What's done</h2>
<div class="prose"><p>In three weeks, from 5 to 23 December, I built everything in the version 1 scope, and added the teacher role, the extension points and the first stage of monitoring. This is what works on the live system, with made-up data:</p></div>
''' + table(["Area","What works","Evidence"], [
        ["Setup and accounts","Branches, circles and teachers; accounts created by the admin; roles and permissions that change without a deploy","<code>management</code>, <code>extension-points</code>"],
        ["Students","A unique number for each student, a warning for a duplicate name in a branch, transfers that keep the record, and statuses instead of deletion","<code>enrollment-and-roster</code>"],
        ["The weekly sheet","From the screen or an Excel template, prefilled from the previous week; works offline; submitting locks it, and edits go through a request","<code>workflow</code>, <code>excel-import</code>, <code>week-lock</code>"],
        ["The monthly report","Generated from the weeks with no extra entry; the director approves it or sends it back","<code>workflow</code>, <code>management</code>"],
        ["Reports","A dashboard per branch, reports for any period, a donor report of totals only, and PDF and Excel export","<code>api</code>, the director's screen tests"],
        ["Notifications","An in-app inbox and phone alerts, plus manual notices whose sender sees who read them","<code>announcements</code>"],
        ["The teacher role","Stages 1 to 6: scoped to their circles, daily attendance and recitation, memorization paths, and offline work","<code>daily</code>, <code>ayah</code>, the teacher screen test"],
        ["Branch rollout","A start per branch set by the director, the three states, and wiping the pilot data","<code>launch</code>, <code>pilot-reset</code>"],
        ["Operations","Monitoring in its first stage, the audit log, and CI on every merge","<code>monitoring</code>, 101 green runs"],
    ]) + '''<div class="prose"><p>The last column names test files in <code>apps/api/test/</code>. Each area is covered in detail in its own chapter: requirements in <a href="02-requirements.html">chapter 2</a>, modules in <a href="03-design.html">chapter 3</a>, and the build stages in <a href="04-implementation.html">chapter 4</a>.</p></div>
<h3>Built isn't the same as achieved</h3>
<div class="prose"><p>I set four measurable objectives for version 1 (<a href="02-requirements.html">chapter 2</a>). Every story behind them is built, but code doesn't achieve an objective. That happens when supervisors actually submit their weeks and the director actually approves the month. So far, no one but me has used the system:</p></div>
''' + table(["Objective","Built","Achieved","How it's measured"], [
        ["G-1 Know attendance without asking anyone",D,V,"Share of circles that submitted their week on time"],
        ["G-2 The monthly report in an hour",D,V,"Time from the end of the month to the approved report"],
        ["G-3 One correct number",D,V,"The register's count against a field count at the end of the pilot"],
        ["G-4 Used without reminders",D,V,"Submission times, and asking supervisors how long it takes"],
    ]))

    # 7.2
    s.append('''<h2 id="s2"><span class="n">7.2</span>What's left in this version</h2>
<div class="prose"><p>I've arranged what's left into three gates. None is passed before the one ahead of it is complete, and none has a date, because the director decides when the branches start (<a href="06-operations.html#s7">section 6.7</a>):</p></div>
''' + fig(labeled([("sys", "Before real data", "Security, backups, and validation with users"), ("data", "The Anaqib pilot", "Measuring what my machine can't"), ("ext", "The common start", "Every branch with real data")], ["then", "if it works"]),
        "Figure 7-1", "The gates left in the current version. Work that doesn't block the pilot, like the rest of the teacher plan, is built alongside it.") + '''
<h3>Gate 1: before real data</h3>
''' + table(["Item","Status","What's needed"], [
        ["Encrypted daily backups, and a successful restore test",X,"Automatic backups outside Supabase, and the backup script committed to the repository"],
        ["A separate database account for the server, apart from migrations and backups",X,"A second database account with fewer privileges for the server"],
        ["Verifying the database's TLS certificate",X,"Supabase's certificate in the configuration instead of accepting any certificate"],
        ["Security headers and a CSP",X,"Headers on the server, and a policy in the front end"],
        ["<code>npm audit</code> and secret scanning",X,"Two steps in CI"],
        ["A forbidden-case test for every route",H,"A fitness check that compares routes with tests"],
        ["Exporting text that looks like a formula",H,"A test that <code>=1+1</code> comes out as text"],
        ["A second incident owner",H,"Someone other than me who knows the plan"],
        ["The user validation session",X,"Update its questions for the current screens, then run it"],
    ]) + note("risk", "This gate alone is what keeps real data out. Nothing has started on the first five controls in the table; they're covered in detail in <a href=\"03-design.html#s8\">section 3.8</a>.") + '''
<h3>Gate 2: the Anaqib pilot</h3>
<div class="prose"><p>Some questions can't be answered by a test on my machine, because they depend on supervisors' phones, the village network and people's time. I'll measure them in the pilot:</p>
<ul>
  <li>Whether data stays on a supervisor's phone for a week offline, and whether alerts actually reach the phone, especially in Safari on an iPhone.</li>
  <li>How long a large Excel upload takes on Vercel, where the function limit is 30 seconds.</li>
  <li>A full cycle (submit, request an edit, send back, approve the month) done by the supervisors and the director, not by me.</li>
  <li>A baseline for the four objectives: a supervisor's time per week, the time to produce the monthly report, and the register's student count against a head count.</li>
  <li>The logs: I'll review them to make sure no student data has appeared in them.</li>
</ul></div>
<h3>Gate 3: the common start</h3>
<div class="prose"><p>The shortest gate, and its tools are already built: a fresh backup and a restore test, then wiping the pilot's weekly data with <code>pilot:reset</code>, then the director sets each branch's start. The WhatsApp report keeps running alongside the system in every branch until the director declares the system's report official.</p></div>
<h3>What gets built alongside the gates</h3>
<div class="prose"><p>None of this blocks the pilot, but it belongs to the current version. First comes the rest of the teacher plan, and each stage is waiting on a decision from me before it can be written:</p></div>
''' + table(["Stage","What it adds","The decision it's waiting on"], [
        ["7. Editing past records","An edit request for a record after its window, with the value before and after","How many days can a teacher edit directly? Do daily records show in reports before approval?"],
        ["8. The circle calendar","Study days, holidays, the circle's hours, and their effect on attendance","Gregorian or Hijri? Does a holiday reduce the days or count as an excuse?"],
        ["9. Term setup","A required screen at the start of a term: students, parents' numbers, prior memorization","A temporary password for a new teacher, or an activation link?"],
        ["10. Student operations","Adding, transferring and changing a student's status from the teacher, queued offline","Does the teacher do these directly, or request approval?"],
        ["11. Notifications and reports","Attendance complete, repeated absence, daily attendance rates","When does the attendance notice go out? Is WhatsApp sent by hand or through a paid provider?"],
        ["12. Integration test","The whole role in one test, with network drops and repeated sends","—"],
    ]) + '''<div class="prose"><p>Two more decisions sit in the same handoff: whether the recitation types are fixed or set by the admin, and which mushaf edition maps a page to its surah and ayah. All ten are in <a href="../../04-implementation/03-teacher-role-handoff.md">the teacher role handoff</a> (Arabic).</p>
<p>After that comes the rest of what I logged as debt in <a href="04-implementation.html#s6">section 4.6</a>. The three that matter most:</p>
<ul>
  <li><strong>How daily records relate to the monthly report:</strong> what a teacher records each day doesn't reach the monthly report, because the month is built from the weekly sheets. This is a decision before it's code.</li>
  <li><strong>Monitoring, stages 2 and 3:</strong> an alert that reaches the admin, a liveness check from outside the system, and a timer for missing sheets.</li>
  <li><strong>Sync:</strong> downloading only what changed since last time instead of everything, before the center outgrows supervisors' phone data plans.</li>
</ul></div>''')

    # 7.3
    s.append('''<h2 id="s3"><span class="n">7.3</span>The future vision</h2>
<div class="prose"><p>Before version 1, I wrote the center's full vision document, which is far larger than what I built. When I set the version 1 scope I left much of it out (<a href="01-discovery.html#s8">section 1.8</a>), and I decided not to add special extension points for it: keeping the design modular would be enough not to block it later. Here I bring together four of those items, the ones closest to the center's daily work. All four are vision, not requirements: no one has approved any of them, and nothing has been built for them except one status, which I mention under the first item.</p></div>
<h3>Advanced memorizers and the completion cycle</h3>
<div class="prose"><p>Students close to completing the Quran follow a separate track at the center, overseen by a supervisor of advanced memorizers. A student hasn't completed the Quran just by reaching the end of the mushaf, only once their memorization has been verified and approved. The document wants the annual report to count completions from that approval alone:</p></div>
''' + fig(labeled([("ext", "Regular or advanced", "in their circle"), ("sys", "Close to completion", "with their own supervisor"), ("sys", "Finished memorizing", "awaiting verification"), ("data", "Approved completion", "counted in the figures")], ["", "", "verified"]),
        "Figure 7-2", "The completion cycle from the full vision document, condensed from six states to four.") + '''
<div class="prose"><p>Of the four items, this is the closest to what I've built. The system already has a “Completed” student status, picked straight from the student's card, with no stage before it and no verification or approval. The donor report counts completions in a period from that status, so the count is only as good as the choice. Roles have been data since ADR-0017, and the teacher came in the same way: a row in the roles table, scoped to their circles. A supervisor of advanced memorizers would be the same, scoped to their circle. Each student's memorization position is already stored, so the system could suggest “close to completion”. Approval, though, is a person's decision, and it needs a new student status that records who approved it and when.</p></div>
<h3>Courses and activities</h3>
<div class="prose"><p>A record for each course or program: name, type, date, length, aim, audience, trainer, participants and results. The point is for management to know what ran in any period, and to include it in the annual achievements. In my design it fits a new module that owns its tables and reaches students and teachers through the public interface of the module that owns them, never through that module's tables (ADR-0016).</p></div>
<h3>Documents</h3>
<div class="prose"><p>The center's documents today are paper and photos on WhatsApp. The vision document wants every record to be a file, a photo or typed data, linked to a student, a teacher, a branch, a circle or a report. That needs something the system doesn't have at all: file storage. The browser never connects to Supabase, so every file would pass through the server, and a Vercel function has a limit on request size. And I left photos out of version 1 on purpose, because they're the most sensitive data there is. So this needs a new architecture decision first, not a new screen.</p></div>
<h3>Salaries</h3>
<div class="prose"><p>Today the finance officer sends a lump sum to each supervisor, who splits it among the branch's teachers, and there's no central record. The document wants, for each employee, the salary due, the payment, any deduction, the payment status and its full history, without requiring teachers to confirm receipt for now. This is financial data about people, so I won't start it until every control in gate 1 is in place, and only behind a dedicated permission held by the people the director names.</p></div>
''' + table(["Item","What the design has today","What it needs","My suggested order"], [
        ["Advanced memorizers","Roles as data, the memorization position, and the “Completed” status","Completion stages and their approval","First"],
        ["Courses","Module boundaries and their public interfaces","A new module and its tables","Second"],
        ["Documents","Nothing","File storage, and a decision on how files get uploaded","After an architecture decision"],
        ["Salaries","Per-user permissions","A finance module, and the full security controls","Last"],
    ]) + note("info", "The order in the last column is my view, not a decision. None of these starts before the Anaqib pilot succeeds and shows that the current version meets its four objectives. If supervisors don't use the weekly sheet, they won't use what comes after it."))

    s.append(pager(EN, 7, "6 · Deployment and operations", "Appendices") + '''
<footer class="foot">
  <span>Sources (Arabic): <a href="../../03-design/HLD/07-cross-cutting-security.md">security and protection strategy</a> · <a href="../../04-implementation/03-teacher-role-handoff.md">teacher role handoff</a> · <a href="../../02-requirements/requirements-analysis.md">requirements analysis</a> · <a href="../../00-sources/README.md">source inventory</a> · the center's full vision document (outside the repository)</span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[7]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[7])]:
    write(out, page(L, 7, fn(), sprite(src)))
