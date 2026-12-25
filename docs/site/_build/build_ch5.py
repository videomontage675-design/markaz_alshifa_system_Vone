# يبني صفحة الفصل الخامس (الاختبار والجودة) بالعربية والإنجليزية.
# الأرقام من تشغيل Vitest كاملاً على main في 25 ديسمبر 2026 (399 اختباراً، 38 ملفاً، كلها ناجحة)،
# ومن e2e/ وplaywright.config.ts و.github/workflows/ci.yml، ومن سجل تشغيلات GitHub Actions.
from site_kit import *

def pyr(levels):
    """هرم الاختبار: (الصنف، العرض٪، العنوان، العدد، الوصف) من القمة إلى القاعدة."""
    out = [f'<div class="lv {c}" style="--w:{w}%"><b>{t}</b><span class="ct">{n}</span><small>{d}</small></div>' for c, w, t, n, d in levels]
    return '<div class="pyr">' + "".join(out) + "</div>"

def job(title, nodes):
    return f'<div class="tier"><h4>{title}</h4>{flow(nodes)}</div>'

# ───────────────────────── العربية ─────────────────────────
AR = dict(AR_BASE,
 title="الاختبار والجودة · توثيق نظام متابعة الحلقات",
 toc=["استراتيجية الاختبار","اختبارات Vitest","اختبارات الشاشات","اختبارات المعمارية والأمن","الفحص الآلي","التحقق مع المستخدمين","حالة الجودة والفجوات"],
)

def ar_body():
    s = []
    s.append('''<p class="eyebrow">الفصل 5 · حالة 25 ديسمبر 2026</p>
<h1>الاختبار والجودة</h1>
<p class="lead">أكتب في هذا الفصل كيف أتأكد أن النظام يعمل: ما الذي أختبره وأين، وكيف يفحص الفحص الآلي كل طلب دمج، وما الذي لم أتحقق منه بعد. وأفصل بين ما تثبته الاختبارات وما لا يثبته إلا مستخدم حقيقي.</p>
<dl class="facts">
  <div><dt>الاختبارات</dt><dd>399 للقواعد والخادم · 36 للشاشات</dd></div>
  <div><dt>الفحص الآلي</dt><dd>101 تشغيل منذ 5 ديسمبر، كلها ناجحة</dd></div>
  <div><dt>التحقق مع المستخدمين</dt><dd>جلسة مصممة، لم تُجرَ بعد</dd></div>
</dl>''')

    # 5.1
    s.append('''<h2 id="s1"><span class="n">5.1</span>استراتيجية الاختبار</h2>
<div class="prose"><p>أختبر كل قاعدة في المكان الذي كُتبت فيه. قواعد الحفظ والحضور والأسابيع في حزمة القواعد، فتُختبر هناك دون قاعدة بيانات ولا متصفح. وما يمر بالقاعدة، كالإقفال عند الرفع واعتماد الشهر، أختبره في الخادم على PGlite في الذاكرة، أي PostgreSQL حقيقية بالترحيلات نفسها. وما يراه المستخدم أختبره في متصفح حقيقي يضغط الأزرار.</p></div>
''' + fig(pyr([
        ("ext", 52, "الشاشات", "36", "Playwright · متصفح بحجم جوال على نسخة تُبذر من جديد كل مرة"),
        ("sys", 76, "الخادم مع القاعدة", "212", "Vitest · المسارات وSQL على PGlite، ومعها فحوص المعمارية"),
        ("data", 100, "القواعد ومنطق الشاشات", "187", "Vitest · دوال خالصة بلا قاعدة ولا متصفح: 96 للقواعد و91 لمنطق الشاشات"),
    ]), "مخطط 5-1", "طبقات الاختبار وعدد اختبارات كل طبقة على <code>main</code>.") + '''
<div class="prose"><p>طبقة الخادم عندي أكبر من قاعدة الهرم المعتاد، ولهذا سبب: أغلب ما يخطئ فيه النظام يقع حيث تلتقي القاعدة بالبيانات، كملف Excel ملتبس أو كشف مقفل أو مشرف يطلب فرعاً غير فرعه. فوضعت الاختبارات حيث يقع الخطأ.</p>
<p>وثلاث عادات تجمع الاختبارات كلها:</p>
<ul>
  <li><strong>اسم الاختبار جملة عربية تصف السلوك</strong>، ويذكر رقم القاعدة التي يحميها، مثل «الكشف المرفوع مقفل، وطلب التعديل يصل إلى المديرة».</li>
  <li><strong>الوقت ثابت.</strong> الاختبارات التي تعتمد على التاريخ تثبّته، مثل السبت 5 ديسمبر 2026، فلا تنجح اليوم وتفشل غداً.</li>
  <li><strong>البيانات وهمية دائماً</strong>، وكل تشغيل يبدأ من قاعدة جديدة.</li>
</ul></div>''')

    # 5.2
    s.append('''<h2 id="s2"><span class="n">5.2</span>اختبارات Vitest</h2>
<div class="prose"><p>399 اختباراً في 38 ملفاً، تعمل كلها بالأمر <code>npm test</code> في نحو 40 ثانية على جهازي. وأشغلها من PowerShell، لأن Git Bash يكتب حرف القرص كبيراً فيفشل كل ملف.</p></div>
<h3>حزمة القواعد: 96 اختباراً في 6 ملفات</h3>
''' + table(["الملف","ما يتحقق منه","العدد"], [
        ["<code>flow.test.ts</code>","التعبئة المسبقة و«لا تغيير»، والأسبوع المتوقع، والاستثناءات قبل الرفع، والشهر المستنبط، والأجزاء المكتملة، وموعد الرفع","39"],
        ["<code>domain.test.ts</code>","بيانات المصحف، وتطبيع الأسماء وكشف التكرار، وتقويم الأسابيع، وصيغة الحفظ، والتحقق من السجل، والحضور والانقطاع، وأرقام الآيات","31"],
        ["<code>period.test.ts</code>","فترات التقارير (R25) وعرض الأسبوع (R26)","9"],
        ["<code>extension.test.ts</code>","الإذن الفعلي، وسجل وحدات الموضع (ADR-0017)","7"],
        ["<code>insights.test.ts</code>","نسب الإحصاء، وما يحتاج نظر المديرة في الشهري","7"],
        ["<code>report-doc.test.ts</code>","وثيقة التقرير","3"],
    ]) + '''
<h3>الخادم: 212 اختباراً في 17 ملفاً</h3>
<div class="prose"><p>كل ملف يبني الخادم كاملاً على قاعدة PGlite جديدة، يرحّلها ويبذرها، ثم يرسل طلبات HTTP كما يرسلها الجوال:</p></div>
''' + table(["الملف","ما يتحقق منه","العدد"], [
        ["<code>excel-import.test.ts</code>","كل حالات قبول ملف الأسبوع ورفضه (ق-04): لا يُقبل ملف ملتبس، ولا يُحفظ شيء قبل التأكيد","33"],
        ["<code>workflow.test.ts</code>","المسارات الكاملة من الإدخال إلى التقرير، من م1 إلى م4","27"],
        ["<code>management.test.ts</code>","أرقام الإدارة، واعتماد الشهر دفعة واحدة، والتذكير، وسجل الطالب","23"],
        ["<code>boundaries.test.ts</code>","حدود الوحدات ونقاط التوسع (<a href=\"#s4\">القسم 5.4</a>)","20"],
        ["<code>week-lock.test.ts</code>","الإقفال عند الرفع (R16)، وطلب التعديل (R20)، والشهري بلا اعتماد المشرف (R21)","13"],
        ["<code>api.test.ts</code>","الترحيلات، والدخول والجلسات","12"],
        ["<code>auth-hardening.test.ts</code>","حد محاولات الدخول والكلمة المؤقتة (<a href=\"#s4\">القسم 5.4</a>)","12"],
        ["<code>extension-points.test.ts</code>","سيناريوهات التوسع الأربعة (<a href=\"#s4\">القسم 5.4</a>)","11"],
        ["<code>routes.test.ts</code>","الدخول، والفرع، وكشف الأسبوع، والتنبيهات، واشتراك الإشعارات","10"],
        ["<code>monitoring.test.ts</code>","تسجيل الأعطال والرفض، وما يراه مسؤول النظام وحده","10"],
        ["<code>launch.test.ts</code>","بداية كل فرع (R27): لا يُحسب الفرع ولا يُرفع له قبلها","9"],
        ["<code>announcements.test.ts</code>","الإشعارات اليدوية: من يرسل، وإلى من، ومن يرى من قرأ","8"],
        ["<code>ayah.test.ts</code>","أرقام الآيات من الرفع إلى الإحصاء، وقبول تطبيق لم يتحدّث","5"],
        ["<code>daily.test.ts</code>","الحضور والتسميع اليومي للمعلم","5"],
        ["<code>db-access.test.ts</code>","إغلاق الوصول العام إلى القاعدة (<a href=\"#s4\">القسم 5.4</a>)","5"],
        ["<code>enrollment-and-roster.test.ts</code>","تاريخ الالتحاق، والكشف الأول من ملف ليس قالب النظام","5"],
        ["<code>pilot-reset.test.ts</code>","مسح بيانات التجربة دون مس غيرها","4"],
    ]) + '''
<h3>منطق الشاشات: 91 اختباراً في 15 ملفاً</h3>
<div class="prose"><p>لا أختبر مكونات React نفسها. أخرج كل قرار من الشاشة إلى دالة في <code>apps/web/src/lib/</code> وأختبرها وحدها: أي فترة تُعرض، وما ينتظر المشرف، ومتى يُطبَّق التحديث. أكبرها:</p></div>
''' + table(["الملف","ما يتحقق منه","العدد"], [
        ["<code>entry.test.ts</code>","اختيار السورة وبطاقة الإدخال","16"],
        ["<code>stats.test.ts</code>","فترات الإحصاء وعناوينها في الورقة","15"],
        ["<code>ops.test.ts</code>","سطر صحة النظام، وأسماء العمليات في سجل التدقيق","10"],
        ["<code>insights.test.ts</code>","نسبة المركز، والفرق عن الفترة السابقة","9"],
        ["<code>update.test.ts</code>","متى يُطبَّق تحديث التطبيق دون أن يضيع إدخال","6"],
    ]) + '''<div class="prose"><p>والعشرة الباقية أصغر: جاهزية الإعداد، وحال الكشف، وأقسام الرئيسية، وصفحتا الطلاب والحلقات، والمزامنة، والتخزين اليومي على الجهاز، وبداية التسميع المقترحة، والكشف بعد رفعه، وعبارة اليوم.</p></div>''')

    # 5.3
    s.append('''<h2 id="s3"><span class="n">5.3</span>اختبارات الشاشات لكل دور</h2>
<div class="prose"><p>بـ Playwright أشغّل الواجهة والخادم معاً، ثم يدخل متصفح Chromium بحجم جوال Pixel 7، بلغة عربية وتوقيت عدن، ويضغط الأزرار كما يضغطها المستخدم. الخادم هنا على منفذ منفصل وقاعدة PGlite تُحذف وتُبذر من جديد قبل كل تشغيل، فلا يمس أي قاعدة أخرى. والاختبارات تعمل واحداً بعد الآخر، لأن كل اختبار يبني على ما غيّره الذي قبله.</p></div>
''' + table(["الملف","الدور","العدد","ما يغطيه"], [
        ["<code>0-every-screen</code>","المشرف والمديرة والمسؤول","3","يمشي على كل رابط من الرئيسية ويفتح كل نوع شاشة مرة، ويفشل عند خطأ في الشيفرة أو «صفحة غير موجودة»"],
        ["<code>1-supervisor</code>","المشرف","9","الدخول، وتصفية الحلقات، وإدخال أسبوع ورفعه، والقفل وطلب التعديل، والرفع دون اتصال، والمنع من الإدارة ومن فروع غيره، والتقارير، والطلاب، والخروج"],
        ["<code>2-manager</code>","المديرة","8","التذكير، والإحصاء والتصدير، والطلاب، ومتابعة الرفع، واعتماد الشهري وإعادته، والتقارير، وبداية الفروع، والمنع من الإعداد"],
        ["<code>3-admin</code>","المسؤول","8","إضافة فرع ومعلم وحلقة ومشرف ثم دخوله، والإعدادات وسلّم التقدير، والكشوف الأولى، والمنع من الإحصاء"],
        ["<code>4-edit-flow</code>","المشرف والمديرة","1","رحلة طلب التعديل كاملة في جلستين معاً: رفع، ثم طلب، ثم سماح، ثم تعديل، ثم رفع"],
        ["<code>5-more-cases</code>","المشرف والمديرة والمسؤول","6","ملف Excel ليس القالب، وملف معدّل يقفل الكشف، وترتيب الدفتر والنقل، وتعديلات الإدارة، وكلمة مرور مشرف، و«اعتمديها كلها»"],
        ["<code>6-teacher-daily</code>","المعلم","1","يحفظ الحضور والتسميع دون اتصال، ثم يزامنهما عند عودته"],
    ]) + '''<div class="prose"><p>وحالة الانقطاع لا أحاكيها بدالة، بل أقطع الشبكة عن المتصفح فعلاً ثم أعيدها، وأتحقق أن ما حُفظ على الجهاز وصل إلى الخادم. وعند فشل أي اختبار تُحفظ صورة للشاشة وتتبّع لكل خطوة.</p></div>''')

    # 5.4
    s.append('''<h2 id="s4"><span class="n">5.4</span>اختبارات المعمارية والأمن</h2>
<div class="prose"><p>بعض القرارات لا يحميها إلا اختبار. قرار مثل «لا تكتب وحدة في جدول لا تملكه» ينكسر بسطر واحد دون أن يلاحظ أحد، فكتبت له فحص لياقة يقرأ الشيفرة نصاً ويفشل عند أول مخالفة.</p></div>
<h3>حدود الوحدات: <code>boundaries.test.ts</code></h3>
''' + table(["المجموعة","ما تمنعه","العدد"], [
        ["ملكية الجداول","جدول بلا مالك أو بمالكين، ووحدة تكتب في جدول غيرها، ووحدة القراءة تكتب","5"],
        ["اتجاه الاستيراد","استيراد من داخل وحدة أخرى إلا عبر <code>index.ts</code>، وطبقة التطبيق تعرف HTTP، وحزمة القواعد تعتمد على غيرها، والشاشات تستورد من الخادم","7"],
        ["نقاط التوسع","السؤال عن الدور بالاسم بدل الإذن، ووحدة أعمال تستدعي الإشعارات مباشرة، وأعمدة الموضع خارج محوّلها","6"],
        ["المسؤولية الواحدة","نقطة التجميع تستعلم غير فحص الصحة، وملف يتجاوز 400 سطر","2"],
    ]) + '''<div class="prose"><p>ومن بين هذه الاختبارات اختبار يتحقق أن الفحص نفسه يرى الكتابات في الجداول، حتى لا ينجح لأنه أعمى.</p></div>
<h3>نقاط التوسع: <code>extension-points.test.ts</code></h3>
<div class="prose"><p>ينفّذ سيناريوهات ADR-0017 الأربعة دون فتح ملف في وحدات الأسبوع أو الشهر أو الطلاب: قناة إشعار جديدة، ومنح إذن أو سحبه بالبيانات، ودور جديد مثل «مشرف اختبارات»، ووحدات الموضع. فإن احتاج سيناريو منها تعديل وحدة أعمال، فقد انكسر الوعد الذي بنيت عليه الإصدار الثاني.</p></div>
<h3>الوصول العام إلى القاعدة: <code>db-access.test.ts</code></h3>
<div class="prose"><p>يحاكي مشروع Supabase جديداً داخل PGlite: ينشئ الدورين <code>anon</code> و<code>authenticated</code> بالصلاحيات التي يمنحها Supabase لكل جدول جديد، ثم يشغّل الترحيلات. وبعدها يتحقق أن كل جدول محمي على مستوى الصفوف، وأن الجدول الذي يُضاف لاحقاً لا يُفتح للدورين تلقائياً، وأن الخادم يعمل كما كان.</p></div>
<h3>الدخول: <code>auth-hardening.test.ts</code> و<code>routes.test.ts</code></h3>
<div class="prose"><ul>
  <li>بعد خمس محاولات فاشلة يُرفض الدخول ولو بالكلمة الصحيحة، وينتهي القفل بعد ربع ساعة. وعشر محاولات متتالية متباعدة تقفل ساعة.</li>
  <li>الاسم غير الموجود يُعامل كالموجود: الرسالة نفسها والقفل نفسه، فلا يعرف المهاجم أي الأسماء حقيقية.</li>
  <li>ثلاثون محاولة من عنوان واحد على أسماء مختلفة تقفل العنوان.</li>
  <li>المحاولات تُسجَّل في سجل الأمان بلا كلمة المرور.</li>
  <li>صاحب الكلمة المؤقتة لا يصل إلى شيء إلا معرفة حسابه وتغييرها والخروج، والمنتهية صلاحيتها تُرفض برسالة واضحة.</li>
</ul></div>
''' + note("warn", "القاعدة أن كل مسار جديد يأتي مع اختبار للمسموح واختبار للممنوع. لكن لا شيء يفرضها آلياً بعد: مسار جديد قد يُدمج دون اختبار 403 إن فاتني في المراجعة."))

    # 5.5
    s.append('''<h2 id="s5"><span class="n">5.5</span>الفحص الآلي</h2>
<div class="prose"><p>مع كل طلب دمج ومع كل دفع إلى <code>main</code> يشغّل GitHub Actions عملين متوازيين على Node 22. لا يُدمج طلب إلا إذا نجح العملان:</p></div>
''' + fig('<div class="tiers" style="gap:12px">' + job("العمل الأول: <code>check</code> · نحو دقيقة", [
        ("ext", "تثبيت الحزم", "npm ci"), ("sys", "فحص الأنواع", "الحزم الثلاث واختبارات الشاشات"), ("data", "Vitest", "399 اختباراً"), ("sys", "البناء", "الخادم والواجهة")]) +
        job("العمل الثاني: <code>e2e</code> · نحو ثلاث دقائق", [
        ("ext", "تثبيت الحزم", "npm ci"), ("sys", "تثبيت Chromium", ""), ("data", "Playwright", "36 اختباراً"), ("out", "عند الفشل فقط", "الصور والتتبّع، 7 أيام")]) + '</div>',
        "مخطط 5-2", "عملا الفحص الآلي في <code>.github/workflows/ci.yml</code>. الأوقات من آخر تشغيل على <code>main</code>، 23 ديسمبر.") + '''
<div class="prose"><p>بدأ الفحص بالعمل الأول وحده، وأضفت عمل الشاشات في <bdi dir="ltr">#29</bdi> يوم 15 ديسمبر. المستودع عام، فلا يطبع الفحص أي سر، وصلاحيته قراءة المحتوى فقط. وسجّل GitHub منذ 5 ديسمبر 101 تشغيل، منها 59 لطلبات دمج و42 لدفع إلى <code>main</code>، وكلها انتهت بالنجاح دون إعادة.</p>
<p>وحين يُدمج طلب في <code>main</code> يبني عمل آخر الواجهة وينشرها على GitHub Pages. أشرح النشر في الفصل السادس.</p></div>''')

    # 5.6
    s.append('''<h2 id="s6"><span class="n">5.6</span>التحقق مع المستخدمين</h2>
<div class="prose"><p>الاختبارات تثبت أن النظام يفعل ما قررته. لكنها لا تثبت أن ما قررته صحيح: أن المشرفة تجد حلقتها دون مساعدة، أو أن المديرة تعرف في عشر ثوانٍ إن كان المركز يحتاج تدخلها. لهذا صممت جلسة تحقق مع مستخدمتين حقيقيتين.</p></div>
''' + table(["البند","التصميم"], [
        ["المشاركات","مشرفة واحدة، والمديرة"],
        ["البيئة","نسخة اختبار محلية، بحساب منفصل لكل دور، وبيانات وهمية فقط"],
        ["المهام","ست للمشرفة، من فتح الحلقة إلى الرفع والانقطاع، وسبع للمديرة، من المتابعة إلى الاعتماد والخصوصية"],
        ["طرق الإجابة","إجابة مفتوحة، واختيار من بدائل، وتقدير احتمالي من 0 إلى 100، ومشاهدة مباشرة لأداء المهمة"],
    ]) + '''<div class="prose"><p>أطرح السؤال بصيغة طلب عمل، وأسجّل الإجابة قبل أن أشرح أي شيء. والتقدير الاحتمالي أجمعه لأعرف ثقة المستخدمة، لا لأعامله رقماً مقيساً.</p></div>
<h3>مقاييس الجلسة</h3>
''' + table(["المهمة","ما أقيسه"], [
        ["مشرفة تجد حلقة وتدخل 20 طالباً","الثواني، والأخطاء، والنجاح"],
        ["مشرفة تجد خطأ وتصححه ثم ترفع","الثواني، والأخطاء، والنجاح"],
        ["مشرفة تفهم حالة الاتصال والحفظ والرفع","إجابة صحيحة قبل الشرح وبعده"],
        ["مديرة تكتشف حاجتها للتدخل","خلال 10 ثوانٍ، ودقة الإجابة"],
        ["مديرة تصل إلى الفرع والحلقة المتأخرة","النقرات، والثواني، والنجاح"],
        ["مديرة تعتمد تقريراً وهمياً أو ترجعه","الثواني، والأخطاء، وفاعلية التنبيه"],
    ]) + '''
<h3>متى أوقف الجلسة</h3>
<div class="prose"><p>أوقف الجلسة ولا أعدّل الواجهة في أثنائها إن عجزت المشرفة عن إكمال حلقة في خمس دقائق، أو اتخذت المديرة قراراً خاطئاً بسبب غموض نص، أو خشيت إحداهما أن بياناتها ضاعت، أو لم تعرف أين ترجع، أو بنت المديرة قراراً على رقم لا يظهر أساسه. وتكتمل الجلسة بقرار واضح: اعتماد، أو تعديل نص، أو تعديل ترتيب، أو تعديل مكوّن، أو جلسة أخرى.</p></div>
''' + note("warn", "لم أُجرِ هذه الجلسة بعد. كتبتها في 6 ديسمبر على شاشات الإصدار الأول، وبعض ما تسأل عنه تغيّر منذ ذلك، مثل زر «لا تغيير للكل» ومنفذ النسخة المحلية. فأحدّث أسئلتها على الشاشات الحالية قبل إجرائها.") + '''
<div class="prose"><p>نص الجلسة كاملاً في <a href="../05-testing/user-verification-session.md">جلسة التحقق</a>.</p></div>''')

    # 5.7
    s.append('''<h2 id="s7"><span class="n">5.7</span>حالة الجودة والفجوات</h2>
<h3>ما أثق به</h3>
<div class="prose"><ul>
  <li>قواعد الحفظ والحضور والأسابيع مختبرة في المكان الذي كُتبت فيه.</li>
  <li>كل حالة قبول أو رفض لملف Excel لها اختبار، فلا يُقفل كشف بملف ملتبس.</li>
  <li>حدود الوحدات لا تتآكل بصمت، ونقاط التوسع الأربع تعمل دون فتح وحدات الأعمال.</li>
  <li>الوصول العام إلى القاعدة مغلق، ومثبت باختبار يحاكي Supabase.</li>
  <li>الحفظ دون اتصال ثم المزامنة مجرّبان في متصفح حقيقي للمشرف والمعلم.</li>
  <li>لم يفشل الفحص الآلي على <code>main</code> مرة.</li>
</ul></div>
<h3>الفجوات</h3>
<div class="prose"><p>رتبتها بأثرها على تشغيل النظام مع مستخدمين حقيقيين:</p></div>
''' + table(["الفجوة","أثرها","ما يلزم"], [
        ["جلسة التحقق لم تُجرَ","قرارات الواجهة من تقديري ومن أبحاث الواجهات، لا من مستخدم","تحديث الأسئلة على الشاشات الحالية، ثم إجراؤها"],
        ["دور المعلم باختبار شاشة واحد، وخارج جولة «كل الشاشات»","شاشة معلم مكسورة قد تمر دون أن يفشل شيء","إضافة حساب المعلم إلى الجولة، واختبارات لصفحاته"],
        ["لا فحص يضمن اختبار الممنوع لكل مسار","مسار جديد قد يُدمج دون اختبار 403","فحص لياقة يقارن المسارات بالاختبارات"],
        ["الشاشات تُختبر في Chromium بمحاكاة جوال فقط","لا يُختبر Safari على iPhone، ولا جوال ضعيف حقيقي","التجربة على جوالات المشرفين في فرع التجربة"],
        ["لا اختبار أداء ولا حمل","حد الدالة على Vercel 30 ثانية، ولم يُجرَّب بملف Excel كبير","قياس رفع كشف كبير على النسخة المنشورة"],
        ["لا قياس للتغطية","لا أعرف أي أجزاء الشيفرة لم يمر بها اختبار","تفعيل التغطية في Vitest، دون فرض نسبة"],
        ["لا فحص آلي لإمكانية الوصول","تباين الألوان وأحجام اللمس تُراجع بالعين","فحص axe داخل اختبارات الشاشات"],
        ["لا <code>npm audit</code> ولا فحص أسرار في الفحص الآلي","ثغرة في مكتبة أو سر مكتوب بالخطأ قد يمر","خطوتان في العمل الأول (<a href=\"03-design.html#s8\">القسم 3.8</a>)"],
    ]))

    s.append(pager(AR, 5, "4 · التنفيذ", "6 · النشر والتشغيل") + '''
<footer class="foot">
  <span>المصادر: <a href="../05-testing/user-verification-session.md">جلسة التحقق</a> · <code>.github/workflows/ci.yml</code> · <code>playwright.config.ts</code> · سجل GitHub Actions</span>
  <span>الأرقام من تشغيل Vitest كاملاً على <code>main</code>، 25 ديسمبر 2026</span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="Testing and quality · Halaqat Tracker Documentation",
 toc=["Test strategy","Vitest tests","Screen tests for every role","Architecture and security tests","Continuous integration","Validation with users","Quality today and the gaps"],
)

def en_body():
    s = []
    s.append('''<p class="eyebrow">Chapter 5 · As of 25 December 2026</p>
<h1>Testing and quality</h1>
<p class="lead">This chapter covers how I make sure the system works: what I test and where, how CI checks every pull request, and what I haven't verified yet. I keep what the tests prove separate from what only a real user can prove.</p>
<dl class="facts">
  <div><dt>Tests</dt><dd>399 for rules and server · 36 for screens</dd></div>
  <div><dt>CI</dt><dd>101 runs since 5 December, all green</dd></div>
  <div><dt>Validation with users</dt><dd>Session designed, not yet run</dd></div>
</dl>''')

    # 5.1
    s.append('''<h2 id="s1"><span class="n">5.1</span>Test strategy</h2>
<div class="prose"><p>I test each rule where it's written. The rules for memorization, attendance and weeks live in the rules package, so they're tested there with no database and no browser. Anything that goes through the database, like locking on submission or approving the month, I test on the server against in-memory PGlite: real PostgreSQL with the same migrations. And what the user sees, I test in a real browser that presses the buttons.</p></div>
''' + fig(pyr([
        ("ext", 52, "Screens", "36", "Playwright · a phone-sized browser on a copy seeded fresh every run"),
        ("sys", 76, "Server with the database", "212", "Vitest · routes and SQL on PGlite, plus the architecture checks"),
        ("data", 100, "Rules and screen logic", "187", "Vitest · pure functions, no database or browser: 96 for the rules and 91 for screen logic"),
    ]), "Figure 5-1", "The test layers and the number of tests in each on <code>main</code>.") + '''
<div class="prose"><p>My server layer is bigger than the usual pyramid's base, and that's on purpose. Most of what goes wrong in this system happens where the rules meet the data: an ambiguous Excel file, a locked sheet, a supervisor asking for a branch that isn't theirs. So that's where I put the tests.</p>
<p>Three habits run through all the tests:</p>
<ul>
  <li><strong>Each test name is an Arabic sentence describing the behavior</strong>, and it cites the rule it protects, such as “a submitted sheet is locked, and the edit request reaches the director”.</li>
  <li><strong>Time is fixed.</strong> Tests that depend on the date pin it, for example to Saturday 5 December 2026, so nothing passes today and fails tomorrow.</li>
  <li><strong>The data is always made up</strong>, and every run starts from a fresh database.</li>
</ul></div>''')

    # 5.2
    s.append('''<h2 id="s2"><span class="n">5.2</span>Vitest tests</h2>
<div class="prose"><p>399 tests in 38 files, all run by <code>npm test</code> in about 40 seconds on my machine. I run them from PowerShell, because Git Bash writes the drive letter in uppercase and every file fails.</p></div>
<h3>The rules package: 96 tests in 6 files</h3>
''' + table(["File","What it checks","Tests"], [
        ["<code>flow.test.ts</code>","Pre-filling and “no change”, the expected week, exceptions before submission, the derived month, completed juz’, and the submission deadline","39"],
        ["<code>domain.test.ts</code>","Mushaf data, name normalization and duplicate detection, the week calendar, the memorization format, record validation, attendance and drop-outs, and verse numbers","31"],
        ["<code>period.test.ts</code>","Report periods (R25) and how a week is shown (R26)","9"],
        ["<code>extension.test.ts</code>","Effective permissions and the position-unit registry (ADR-0017)","7"],
        ["<code>insights.test.ts</code>","Statistics ratios, and what needs the director's attention in the monthly report","7"],
        ["<code>report-doc.test.ts</code>","The report document","3"],
    ]) + '''
<h3>The server: 212 tests in 17 files</h3>
<div class="prose"><p>Each file builds the whole server on a fresh PGlite database, migrates and seeds it, then sends HTTP requests the way the phone does:</p></div>
''' + table(["File","What it checks","Tests"], [
        ["<code>excel-import.test.ts</code>","Every case of accepting or rejecting a week file (S-04): no ambiguous file gets in, and nothing is saved before confirmation","33"],
        ["<code>workflow.test.ts</code>","The full paths from entry to report, M1 to M4","27"],
        ["<code>management.test.ts</code>","Management figures, approving the month in one go, reminders and the student record","23"],
        ["<code>boundaries.test.ts</code>","Module boundaries and extension points (<a href=\"#s4\">section 5.4</a>)","20"],
        ["<code>week-lock.test.ts</code>","Locking on submission (R16), edit requests (R20), and the monthly report without supervisor approval (R21)","13"],
        ["<code>api.test.ts</code>","Migrations, sign-in and sessions","12"],
        ["<code>auth-hardening.test.ts</code>","Sign-in attempt limits and temporary passwords (<a href=\"#s4\">section 5.4</a>)","12"],
        ["<code>extension-points.test.ts</code>","The four extension scenarios (<a href=\"#s4\">section 5.4</a>)","11"],
        ["<code>routes.test.ts</code>","Sign-in, the branch, the week sheet, alerts and push subscriptions","10"],
        ["<code>monitoring.test.ts</code>","Recording failures and rejections, and what only the admin sees","10"],
        ["<code>launch.test.ts</code>","Each branch's start (R27): a branch isn't counted and can't submit before it","9"],
        ["<code>announcements.test.ts</code>","Manual notices: who sends, to whom, and who sees who has read them","8"],
        ["<code>ayah.test.ts</code>","Verse numbers from submission to statistics, and accepting an app that hasn't updated","5"],
        ["<code>daily.test.ts</code>","The teacher's daily attendance and recitation","5"],
        ["<code>db-access.test.ts</code>","Public database access is closed (<a href=\"#s4\">section 5.4</a>)","5"],
        ["<code>enrollment-and-roster.test.ts</code>","The enrollment date, and a first roster from a file that isn't the system template","5"],
        ["<code>pilot-reset.test.ts</code>","Wiping the pilot's data without touching anything else","4"],
    ]) + '''
<h3>Screen logic: 91 tests in 15 files</h3>
<div class="prose"><p>I don't test the React components themselves. I move every decision out of the screen into a function in <code>apps/web/src/lib/</code> and test that on its own: which period to show, what the supervisor has waiting, when to apply an update. The largest:</p></div>
''' + table(["File","What it checks","Tests"], [
        ["<code>entry.test.ts</code>","Choosing the surah, and the entry card","16"],
        ["<code>stats.test.ts</code>","Statistics periods and their titles on the sheet","15"],
        ["<code>ops.test.ts</code>","The system-health line, and operation names in the audit log","10"],
        ["<code>insights.test.ts</code>","The center's rate, and the change from the previous period","9"],
        ["<code>update.test.ts</code>","When to apply an app update without losing an entry","6"],
    ]) + '''<div class="prose"><p>The other ten are smaller: setup readiness, the sheet's status, home sections, the students and circles pages, sync, daily storage on the device, the suggested recitation start, the sheet after submission, and the daily phrase.</p></div>''')

    # 5.3
    s.append('''<h2 id="s3"><span class="n">5.3</span>Screen tests for every role</h2>
<div class="prose"><p>With Playwright I start the front end and the server together, then a Chromium browser the size of a Pixel 7, set to Arabic and the Aden time zone, presses the buttons the way a user would. The server runs on its own port with a PGlite database that's deleted and re-seeded before every run, so it never touches another database. The tests run one after another, because each builds on what the one before it changed.</p></div>
''' + table(["File","Role","Tests","What it covers"], [
        ["<code>0-every-screen</code>","Supervisor, director, admin","3","Follows every link from home and opens each kind of screen once; fails on a code error or a “page not found”"],
        ["<code>1-supervisor</code>","Supervisor","9","Sign-in, filtering circles, entering and submitting a week, the lock and edit request, submitting offline, being kept out of admin pages and other branches, reports, students, sign-out"],
        ["<code>2-manager</code>","Director","8","Reminders, statistics and export, students, submission tracking, approving and returning the monthly report, reports, branch starts, being kept out of setup"],
        ["<code>3-admin</code>","Admin","8","Adding a branch, a teacher, a circle and a supervisor who then signs in; settings and the grade scale; first rosters; being kept out of statistics"],
        ["<code>4-edit-flow</code>","Supervisor and director","1","The whole edit-request journey in two sessions at once: submit, request, allow, edit, submit"],
        ["<code>5-more-cases</code>","Supervisor, director, admin","6","An Excel file that isn't the template, an edited file that locks the sheet, notebook order and transfers, admin edits, a supervisor's password, and “approve them all”"],
        ["<code>6-teacher-daily</code>","Teacher","1","Saves attendance and recitation offline, then syncs them when back online"],
    ]) + '''<div class="prose"><p>I don't fake going offline with a function: I actually cut the browser's network, bring it back, and check that what was saved on the device reached the server. When a test fails, a screenshot and a trace of every step are kept.</p></div>''')

    # 5.4
    s.append('''<h2 id="s4"><span class="n">5.4</span>Architecture and security tests</h2>
<div class="prose"><p>Some decisions are only protected by a test. A rule like “no module writes to a table it doesn't own” can break with one line and nobody would notice, so I wrote a fitness check that reads the code as text and fails on the first violation.</p></div>
<h3>Module boundaries: <code>boundaries.test.ts</code></h3>
''' + table(["Group","What it prevents","Tests"], [
        ["Table ownership","A table with no owner or two, a module writing to another's table, the read module writing anything","5"],
        ["Import direction","Importing from inside another module except through <code>index.ts</code>, the application layer knowing HTTP, the rules package depending on anything else, screens importing from the server","7"],
        ["Extension points","Asking about a role by name instead of a permission, a business module calling notifications directly, position columns outside their adapter","6"],
        ["Single responsibility","The composition root querying anything but the health check, a file over 400 lines","2"],
    ]) + '''<div class="prose"><p>One of these tests checks that the check itself can see table writes, so it can't pass by being blind.</p></div>
<h3>Extension points: <code>extension-points.test.ts</code></h3>
<div class="prose"><p>It runs the four ADR-0017 scenarios without opening a file in the week, month or students modules: a new notification channel, granting or revoking a permission through data, a new role such as an “exams supervisor”, and position units. If any of them ever needs a business module changed, the promise I built version 2 on is broken.</p></div>
<h3>Public database access: <code>db-access.test.ts</code></h3>
<div class="prose"><p>It simulates a new Supabase project inside PGlite: it creates the <code>anon</code> and <code>authenticated</code> roles with the privileges Supabase grants on every new table, then runs the migrations. It then checks that every table has row-level security, that a table added later isn't opened to those roles automatically, and that the server still works.</p></div>
<h3>Sign-in: <code>auth-hardening.test.ts</code> and <code>routes.test.ts</code></h3>
<div class="prose"><ul>
  <li>After five failed attempts sign-in is refused even with the right password, and the lock ends after fifteen minutes. Ten spaced-out failures in a row lock it for an hour.</li>
  <li>An unknown username is treated like a real one: same message, same lock, so an attacker can't tell which names exist.</li>
  <li>Thirty attempts from one address across different names lock that address.</li>
  <li>Attempts are written to the security log without the password.</li>
  <li>Someone with a temporary password can do nothing except see their account, change it, and sign out; an expired one is refused with a clear message.</li>
</ul></div>
''' + note("warn", "The rule is that every new route comes with a test for the allowed case and one for the forbidden case. But nothing enforces it automatically yet: a new route could be merged without a 403 test if I missed it in review."))

    # 5.5
    s.append('''<h2 id="s5"><span class="n">5.5</span>Continuous integration</h2>
<div class="prose"><p>On every pull request and every push to <code>main</code>, GitHub Actions runs two jobs in parallel on Node 22. A pull request is merged only when both pass:</p></div>
''' + fig('<div class="tiers" style="gap:12px">' + job("Job 1: <code>check</code> · about a minute", [
        ("ext", "Install", "npm ci"), ("sys", "Type check", "The three packages and the screen tests"), ("data", "Vitest", "399 tests"), ("sys", "Build", "Server and front end")]) +
        job("Job 2: <code>e2e</code> · about three minutes", [
        ("ext", "Install", "npm ci"), ("sys", "Install Chromium", ""), ("data", "Playwright", "36 tests"), ("out", "Only on failure", "Screenshots and traces, kept 7 days")]) + '</div>',
        "Figure 5-2", "The two CI jobs in <code>.github/workflows/ci.yml</code>. Times are from the last run on <code>main</code>, 23 December.") + '''
<div class="prose"><p>CI started with the first job alone; I added the screen-test job in #29 on 15 December. The repository is public, so CI prints no secrets and only has permission to read the contents. Since 5 December GitHub has recorded 101 runs, 59 for pull requests and 42 for pushes to <code>main</code>, and every one passed without a re-run.</p>
<p>When a pull request is merged into <code>main</code>, another job builds the front end and publishes it to GitHub Pages. Chapter 6 covers deployment.</p></div>''')

    # 5.6
    s.append('''<h2 id="s6"><span class="n">5.6</span>Validation with users</h2>
<div class="prose"><p>The tests prove the system does what I decided. They don't prove that what I decided is right: that a supervisor finds her circle without help, or that the director can tell within ten seconds whether the center needs her. So I designed a validation session with two real users.</p></div>
''' + table(["Item","Design"], [
        ["Participants","One supervisor and the director"],
        ["Setting","A local test copy, a separate account for each role, made-up data only"],
        ["Tasks","Six for the supervisor, from opening a circle to submitting and going offline; seven for the director, from tracking to approval and privacy"],
        ["Kinds of answer","Open answers, a choice between options, a likelihood estimate from 0 to 100, and direct observation of the task"],
    ]) + '''<div class="prose"><p>I phrase each question as a task, and I record the answer before explaining anything. I collect the likelihood estimates to learn how confident the user feels, not to treat them as measurements.</p></div>
<h3>What the session measures</h3>
''' + table(["Task","What I measure"], [
        ["A supervisor finds a circle and enters 20 students","Seconds, errors, success"],
        ["A supervisor finds a mistake, fixes it and submits","Seconds, errors, success"],
        ["A supervisor understands the connection, save and submit status","A correct answer before and after explaining"],
        ["The director spots that she needs to step in","Within 10 seconds, and how accurate she is"],
        ["The director reaches the late branch and circle","Taps, seconds, success"],
        ["The director approves or returns a mock report","Seconds, errors, whether the warning works"],
    ]) + '''
<h3>When I stop the session</h3>
<div class="prose"><p>I stop the session, without changing the interface mid-way, if the supervisor can't finish a circle in five minutes, if the director makes a wrong call because of unclear wording, if either fears her data is lost, if she can't tell how to go back, or if the director bases a decision on a number whose basis isn't shown. The session ends with a clear decision: approve, change wording, change order, change a component, or run another session.</p></div>
''' + note("warn", "I haven't run this session yet. I wrote it on 6 December against the version 1 screens, and some of what it asks about has changed since, such as the “no change for all” button and the local copy's port. I'll update its questions for the current screens before running it.") + '''
<div class="prose"><p>The full session script is in <a href="../../05-testing/user-verification-session.md">the validation session</a> (Arabic).</p></div>''')

    # 5.7
    s.append('''<h2 id="s7"><span class="n">5.7</span>Quality today and the gaps</h2>
<h3>What I trust</h3>
<div class="prose"><ul>
  <li>The rules for memorization, attendance and weeks are tested where they're written.</li>
  <li>Every case of accepting or rejecting an Excel file has a test, so no sheet gets locked by an ambiguous file.</li>
  <li>Module boundaries can't erode silently, and the four extension points work without opening the business modules.</li>
  <li>Public access to the database is closed, and a test that simulates Supabase proves it.</li>
  <li>Saving offline and then syncing is exercised in a real browser for both the supervisor and the teacher.</li>
  <li>CI has never failed on <code>main</code>.</li>
</ul></div>
<h3>The gaps</h3>
<div class="prose"><p>Ordered by their effect on running the system with real users:</p></div>
''' + table(["Gap","Effect","What it needs"], [
        ["The validation session hasn't run","Interface decisions come from my judgment and the UI research, not from a user","Update the questions for the current screens, then run it"],
        ["The teacher role has one screen test and isn't in the every-screen walk","A broken teacher screen could get through without anything failing","Add the teacher account to the walk, and tests for its pages"],
        ["Nothing ensures every route has a forbidden test","A new route could be merged without a 403 test","A fitness check that matches routes to tests"],
        ["Screens are tested only in Chromium emulating a phone","Safari on iPhone isn't tested, nor a real low-end phone","The pilot on supervisors' own phones"],
        ["No performance or load testing","The Vercel function limit is 30 seconds, and it hasn't been tried with a large Excel file","Time a large sheet upload on the deployed copy"],
        ["No coverage measurement","I don't know which parts of the code no test reaches","Turn on coverage in Vitest, without enforcing a percentage"],
        ["No automated accessibility check","Color contrast and touch-target sizes are checked by eye","An axe check inside the screen tests"],
        ["No <code>npm audit</code> or secret scanning in CI","A vulnerable library or a secret written by mistake could get through","Two steps in the first job (<a href=\"03-design.html#s8\">section 3.8</a>)"],
    ]))

    s.append(pager(EN, 5, "4 · Implementation", "6 · Deployment and operations") + '''
<footer class="foot">
  <span>Sources: <a href="../../05-testing/user-verification-session.md">validation session</a> (Arabic) · <code>.github/workflows/ci.yml</code> · <code>playwright.config.ts</code> · GitHub Actions history</span>
  <span>Figures from a full Vitest run on <code>main</code>, 25 December 2026</span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[5]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[5])]:
    write(out, page(L, 5, fn(), sprite(src)))
