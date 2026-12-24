# يبني صفحة الفصل الثالث (التصميم المعماري) بالعربية والإنجليزية.
from site_kit import *

C = lambda *xs: "، ".join(f"<code>{x}</code>" for x in xs)
CE = lambda *xs: ", ".join(f"<code>{x}</code>" for x in xs)

def tiers(L):
    """مخطط السياق والحاويات: ثلاث طبقات تشغيل، وخدمات خارجية في الأسفل."""
    def tier(icon, h, nodes):
        row = "".join(f'<div class="node {c}"><b>{b}</b><span>{sp}</span></div>' for c, b, sp in nodes)
        return f'<div class="tier"><h4><svg class="icon"><use href="#{icon}"/></svg>{h}</h4><div class="row">{row}</div></div>'
    link = lambda t: f'<div class="link" aria-hidden="true"><i></i><span>{t}</span><i></i></div>'
    t = L["tiers"]
    side = "".join(f'<div class="node ext"><b>{b}</b><span>{sp}</span></div>' for b, sp in t["side"])
    return ('<div class="tiers">' + tier("i-phone", *t["device"]) + link(t["l1"]) + tier("i-server", *t["server"])
            + link(t["l2"]) + tier("i-database", *t["db"]) + f'<div class="side">{side}</div></div>')

# الوحدات كما في apps/api/test/boundaries.test.ts (خريطة OWNERS)، والمسارات من http/routes.ts.
# (الرمز، العربية، الإنجليزية، الجداول، عدد المسارات)
MODS = [
 ("identity", "الهوية", "الدخول والجلسات وكلمات المرور والحسابات", "Identity", "Sign-in, sessions, passwords and accounts", ["users", "sessions"], 7),
 ("access", "الأذونات", "authorize والأدوار واستثناءات الحساب", "Access", "authorize, roles and per-account exceptions", ["roles", "role_permissions", "user_permissions", "user_branches", "user_circles"], 3),
 ("organization", "الهيكل", "الفروع والمعلمون والحلقات والإعدادات وبداية الفرع", "Organization", "Branches, teachers, circles, settings and branch start", ["branches", "teachers", "circles", "grade_scale", "settings"], 13),
 ("students", "الطلاب", "الإضافة والنقل والحالة والكشوف الأولى ومسار الحفظ", "Students", "Adding, moving, status, first rosters and memorization path", ["students", "student_transfers", "memorization_paths", "student_memorization_paths"], 11),
 ("weekly", "الأسبوع", "رفع الكشف وقفله وطلب تعديله وقالب Excel", "Weekly", "Submitting, locking and edit requests for the sheet, Excel template", ["week_submissions", "weekly_records", "processed_commands", "week_edit_requests"], 7),
 ("daily", "اليومي", "حضور المعلم وتسميعه في يومه", "Daily", "The teacher's attendance and recitation for the day", ["daily_attendance", "daily_recitations", "daily_recitation_types", "daily_processed_commands"], 6),
 ("monthly", "الشهر", "التقرير المستنبط واعتماده وإرجاعه", "Monthly", "The derived report, its approval and return", ["monthly_reports"], 6),
 ("notifications", "الإشعارات", "الصندوق والقنوات والإشعارات اليدوية", "Notifications", "Inbox, channels and manual notices", ["notifications", "push_subscriptions", "notification_channel_prefs", "notification_deliveries", "announcements"], 12),
 ("insights", "القراءة", "اللوحات والإحصاء والتقارير والتصدير", "Insights", "Dashboards, statistics, reports and export", [], 10),
 ("monitoring", "المراقبة", "الأعطال وسجل التدقيق لمسؤول النظام", "Monitoring", "Failures and the audit log for the admin", ["ops_events"], 2),
]

def mods(lang):
    out = []
    for code, ar, ard, en, end, tabs, n in MODS:
        name, desc = (ar, ard) if lang == "ar" else (en, end)
        if tabs:
            t = (C if lang == "ar" else CE)(*tabs)
        else:
            t = "لا جداول: قراءة فقط" if lang == "ar" else "No tables: read only"
        routes = (("مساران" if n == 2 else f"{n} مسارات" if 3 <= n <= 10 else f"{n} مساراً") if lang == "ar" else f"{n} routes")
        cls = "out" if code == "monitoring" else "sys"
        extra = ""
        if code == "monitoring":
            extra = " · " + ("في فرع لم يُدمج" if lang == "ar" else "on an unmerged branch")
        out.append(f'<div class="node {cls}"><b>{name} <code>{code}</code></b><span>{desc}</span><small>{t}<br>{routes}{extra}</small></div>')
    return '<div class="mods">' + "".join(out) + "</div>"

def shots(L, items):
    pre = L["pre"] + "../03-design/screens/"
    return '<div class="shots">' + "".join(
        f'<figure><a href="{pre}{src}"><img src="{pre}{src}" alt="{alt}" loading="lazy" width="400" height="860"></a><figcaption><b>{t}</b>{cap}</figcaption></figure>'
        for src, t, cap, alt in items) + "</div>"

# ───────────────────────── العربية ─────────────────────────
AR = dict(AR_BASE,
 title="التصميم المعماري · توثيق نظام متابعة الحلقات",
 toc=["مبادئ التصميم وقيوده","المعمارية","سجل القرارات","الوحدات والمكونات","تصميم البيانات","الواجهة البرمجية","العمل دون اتصال والمزامنة","الأمن والخصوصية","تجربة المستخدم","تصاميم الشاشات","نقاط التوسع"],
 tiers=dict(
  device=("جوال المستخدم أو حاسوبه", [("sys", "تطبيق PWA", "React وVite، وشاشات كل دور"), ("data", "IndexedDB", "المسودات، وطابور الرفع، وآخر بيانات"), ("sys", "Service Worker", "يفتح التطبيق دون اتصال")]),
  l1="HTTPS · JSON · رمز الجلسة",
  server=("Vercel · دالة واحدة", [("sys", "خادم Hono", "التوجيه، والجلسة، والإذن"), ("sys", "عشر وحدات", "كل وحدة تملك جداولها"), ("sys", "حزمة القواعد", "الشيفرة نفسها التي في الجوال")]),
  l2="SQL عبر TLS",
  db=("Supabase", [("data", "PostgreSQL", "مصدر الحقيقة، ولا يصل إليها إلا الخادم")]),
  side=[("GitHub Pages", "يقدّم ملفات الواجهة"), ("خدمة Push في المتصفح", "تنبيه الجوال والتطبيق مغلق"), ("GitHub Actions", "الفحص الآلي لكل طلب دمج")],
 ),
)

def ar_body():
    s = []
    s.append('''<p class="eyebrow">الفصل 3 · من 5 إلى 17 ديسمبر 2026، وما تغيّر بعدها</p>
<h1>التصميم المعماري</h1>
<p class="lead">في هذا الفصل أشرح كيف قررت شكل النظام قبل أن أكتب شيفرته، ثم كيف فرضت هذا الشكل في الشيفرة حتى لا يتآكل مع كل ميزة جديدة: الأسلوب المعماري، والقرارات وأسبابها، والوحدات وما تملكه، والبيانات والأمن، والواجهة التي يراها كل دور.</p>
<dl class="facts">
  <div><dt>القرارات</dt><dd>13 قراراً معمارياً، 12 منها مقبول</dd></div>
  <div><dt>الخادم</dt><dd>10 وحدات · 77 مساراً</dd></div>
  <div><dt>البيانات</dt><dd>32 جدولاً في 17 ترحيلاً</dd></div>
</dl>''')

    # 3.1
    s.append('''<h2 id="s1"><span class="n">3.1</span>مبادئ التصميم وقيوده</h2>
<div class="prose"><p>قبل أي قرار كتبت القيود التي لا أملك تغييرها، لأن كل قرار بعدها يُقاس بها:</p></div>
''' + table(["القيد","مصدره","أثره في التصميم"], [
        ["الكلفة صفر تقريباً، والمركز خيري لا دخل له","م غ-08","خادم واحد وقاعدة واحدة على خطط مجانية، ولا خدمة مدفوعة"],
        ["مسؤول تقني واحد، وهو أنا","أ-10","أقل عدد من الأجزاء، ولغة برمجة واحدة في الطرفين"],
        ["إنترنت ضعيف وكهرباء تنقطع في القرى","ق-05، م غ-01","العمل دون اتصال حتى 7 أيام، والإرسال وحده دون تكرار"],
        ["جوالات أندرويد شخصية، إصدار 9 فأحدث","ج-12","تطبيق ويب يُثبَّت من المتصفح، دون متجر"],
        ["مستخدمون خبرتهم التقنية محدودة","م غ-04، م غ-05","الإدخال بالاختيار لا بالكتابة، والنظام يُتعلَّم في جلسة واحدة"],
        ["بيانات أطفال وأسر","ASR-07","الخادم وحده يصل إلى القاعدة، وتقرير الداعمين أرقام مجمّعة فقط"],
        ["العربية كاملة، من اليمين إلى اليسار","م غ-03","واجهة RTL، والطباعة من المتصفح لأنه يشكّل العربية صحيحة"],
    ]) + '''<div class="prose">
<p>ومن هذه القيود خرجت المبادئ التي أرجع إليها في كل قرار:</p>
<ul>
  <li><strong>القاعدة تُكتب مرة واحدة</strong> في حزمة <code>packages/domain</code>، فينفذها الجوال دون اتصال والخادم وقراءة Excel بالشيفرة نفسها.</li>
  <li><strong>الخادم هو المرجع.</strong> الواجهة تسهّل الإدخال وتنبّه، والخادم وحده يقرر القبول أو الرفض. والمتصفح لا يتصل بالقاعدة أبداً.</li>
  <li><strong>الأبسط الذي يكفي.</strong> لا أبني طبقة إلا حيث تغيّر شيء فعلاً أو تغيّره متوقع بنص مكتوب.</li>
  <li><strong>كل جزء قابل للنقل.</strong> PostgreSQL قياسية وخادم Node عادي، فأنقل أي جزء إلى مزوّد آخر بتغيير الإعدادات وحدها.</li>
  <li><strong>القرار مكتوب.</strong> لكل قرار كبير سجل ADR فيه سببه وبدائله، ولا يصير «مقبولاً» إلا بقرار صريح. ولا أكتب رقماً لم أقسه.</li>
  <li><strong>الحدود تُفحص آلياً.</strong> ما اتفقت عليه في الوثائق أحوّله إلى اختبار يفشل إن خالفته.</li>
</ul>
</div>''')

    # 3.2
    s.append('''<h2 id="s2"><span class="n">3.2</span>المعمارية</h2>
<div class="prose">
<p>اخترت تطبيقاً متكاملاً معيارياً (Modular Monolith): خادم واحد يُنشر قطعة واحدة، مقسّم من داخله إلى وحدات بحسب المجال، مع قاعدة بيانات واحدة. قارنته بخلفية جاهزة مثل Firebase، وبمنصة منخفضة الشيفرة مثل AppSheet. الخلفية الجاهزة توزّع المنطق بين العميل وقواعد الأمان والدوال السحابية، والمنصة لا تضمن قالب Excel بخانات مقفلة ولا واجهة عربية سريعة. أما الخدمات المصغرة فلم أقيّمها أصلاً: لا فرق متعددة، ولا حمل يستدعيها.</p>
<p>وفي وقت التشغيل يتكون النظام من ثلاثة أجزاء: تطبيق ويب تقدمي (PWA) على جوال المستخدم أو حاسوبه، وخادم API، وقاعدة PostgreSQL.</p>
</div>
''' + fig(tiers(AR), "مخطط 3-1", "السياق والحاويات. الإطار المتقطع حدّ تشغيل، والرمادي خدمة خارجية. الطريق الوحيد إلى القاعدة يمر بالخادم.") + '''
<h3>النشر</h3>
''' + table(["الجزء","المكان","الكلفة","ما يجب معرفته"], [
        ["الشيفرة","مستودع GitHub عام","مجاني","لا أسرار فيه ولا بيانات حقيقية"],
        ["الواجهة","GitHub Pages","مجاني","ملفات ثابتة، والتحديث يصل عند الاتصال"],
        ["الخادم","Vercel، خطة Hobby","مجاني","للاستعمال غير التجاري، ومهلة الدالة 30 ثانية، ولا يطبّق الترحيلات"],
        ["القاعدة","Supabase، الخطة المجانية","مجاني","500 ميغابايت، ولا نسخ احتياطي تلقائي، وتتوقف بعد أسبوع دون نشاط"],
        ["الفحص الآلي","GitHub Actions","مجاني ضمن الحصة","فحص الأنواع، والاختبارات، والبناء، واختبارات الشاشات"],
        ["التطوير المحلي","PGlite","—","قاعدة PostgreSQL داخل العملية نفسها حين يكون <code>DATABASE_URL</code> فارغاً"],
    ]) + note("info", "كان الخادم في القرار الأول على Render. ويوم التنفيذ نفسه طلب Render بطاقة ائتمان لا أملكها، فنقلته إلى Vercel الذي يكتفي برقم جوال. ولم يتغير في الشيفرة إلا ملف البناء، لأن الخادم لا يعتمد على ميزة خاصة بأي مزوّد."))

    # 3.3
    A, P = B("done", "مقبول"), B("part", "مقترح")
    s.append('''<h2 id="s3"><span class="n">3.3</span>سجل القرارات</h2>
<div class="prose"><p>كتبت كل قرار كبير في سجل ADR بقالب واحد: القرار أولاً، ثم السياق، ثم البدائل التي قيّمتها فعلاً، ثم العواقب وشروط إعادة النظر. والحالة تبدأ «مقترحاً» ولا تصير «مقبولاً» إلا بقراري الصريح. هذه القرارات الثلاثة عشر:</p></div>
''' + table(["ADR","القرار","لماذا","ما رفضته","الحالة"], [
        ["0001","تطبيق متكامل معياري","القواعد في مكان واحد، وأقل الأجزاء لمسؤول واحد","خلفية جاهزة (BaaS)، ومنصة منخفضة الشيفرة",A + "<small>5 ديسمبر</small>"],
        ["0002","تطبيق ويب تقدمي واحد لكل الأدوار","شيفرة واحدة، ولا متجر، والتحديث يصل وحده","تطبيق أندرويد أصلي. والغلاف الأصلي احتياط إن مسح المتصفح البيانات",A],
        ["0003","طابور رفع بالأسبوع الكامل ومفتاح عدم تكرار، والخادم هو المرجع","يطابق وحدة العمل الفعلية: «رفع أسبوع حلقة»","مزامنة الفروقات صفاً صفاً",A],
        ["0004","قاعدة علائقية، PostgreSQL","المحرك يفرض القيود: رقم فريد، وسجل واحد للطالب في الأسبوع","قاعدة وثائقية مثل Firestore",A],
        ["0005","Supabase المجاني بوصفه PostgreSQL قياسية","مجاني، ويُنقل بنسخ البيانات وتغيير عنوان الاتصال","خدمات Supabase الخاصة: Auth وRealtime وواجهة REST",A],
        ["0006","حسابات ينشئها مسؤول النظام، وجلسة طويلة، والتفويض في الخادم","لا جهة خارجية ولا كلفة، والإدخال يستمر دون اتصال","رمز تحقق بالرسائل، والدخول بحساب Google",A + "<small>عدّله 0017</small>"],
        ["0007","صندوق إشعارات داخلي هو المرجع، وWeb Push إضافة","قرار المديرة: الإشعار داخل النظام ودون كلفة","واتساب والرسائل، خارج النطاق",A],
        ["0008","موضع الحفظ سورة أو جزء، والآيات اختيارية لسورة واحدة","المعلمون يكتبون الآيات، والسورة الطويلة كانت تُظهر الطالب «لم يتقدّم»","آيات إلزامية دائماً",A + "<small>8 ديسمبر</small>"],
        ["0012","Excel في الخادم بمكتبة exceljs، وPDF بطباعة المتصفح","تشغيل متصفح كامل ثقيل على خادم مجاني","PDF في الخادم بمتصفح مدمج",P + "<small>ومنفّذ</small>"],
        ["0013","TypeScript في الطرفين، وحزمة قواعد مشتركة","القاعدة تُكتب مرة وتعمل في ثلاثة أماكن","خادم Python أو PHP، وإطار Next.js",A],
        ["0015","GitHub عام، والواجهة على GitHub Pages، والخادم على Vercel","مجاني واحترافي، ويبدأ من GitHub","Render، لأنه طلب بطاقة ائتمان",A + "<small>عُدّل يوم صدوره</small>"],
        ["0016","حدود الوحدات تُفحص بالاختبار، ومالك واحد لكل جدول، ومنافذ في أربعة مواضع","القيد في 0001 بدأ يتآكل: خمس كتابات في جداول وحدات أخرى","الاكتفاء بالاتفاق المكتوب، ومعمارية نظيفة كاملة، ومخطط قاعدة لكل وحدة",A + "<small>15 ديسمبر</small>"],
        ["0017","أربع نقاط توسع: الإذن، والأدوار بيانات، وقنوات الإشعار، ووحدات الموضع","أربعة تغييرات متوقعة كانت تسبب تعديلات متسلسلة","تنفيذ منفذ الإشعار وحده",A + "<small>17 ديسمبر</small>"],
    ]) + '''<div class="prose">
<p>الأرقام 0009 إلى 0011 و0014 حجزتها لقرارات التصميم التفصيلي ولم أكتبها: بدأت البناء قبل اكتمال وثائق المستوى التفصيلي، فحسمت الشيفرة والترحيلات تلك المسائل. وقرار التصدير 0012 ما زال «مقترحاً» في سجله مع أنه منفّذ، لأني لم أقس أداءه وذاكرته على Vercel بعد.</p>
<p>الفهرس الكامل والقرارات بنصها في <a href="../03-design/ADR/README.md">سجل القرارات</a>.</p>
</div>''')

    # 3.4
    s.append('''<h2 id="s4"><span class="n">3.4</span>الوحدات والمكونات</h2>
<div class="prose">
<p>الخادم عشر وحدات في <code>apps/api/src/modules/</code>. لكل وحدة جداول تملكها، ولا يكتب فيها غيرها. ومن يحتاج تغييراً في جدول وحدة أخرى يطلبه بدالة تصدّرها تلك الوحدة من <code>index.ts</code>، داخل المعاملة نفسها.</p>
</div>
''' + fig(mods("ar"), "مخطط 3-2", "الوحدات العشر، وما تملكه كل وحدة من جداول، وعدد مساراتها. ويضيف الجميع إلى <code>audit_log</code> ولا يعدّله أحد، ويكتب الترحيل وحده <code>position_units</code>.") + '''
<h3>داخل الوحدة</h3>
<div class="prose"><p>في كل وحدة ثلاث طبقات، والاعتماد يتجه إلى الداخل فقط:</p></div>
''' + fig(flow([("sys", "<code>http/routes.ts</code>", "يقرأ الطلب ويفحص الإذن والنطاق"), ("sys", "<code>application/</code>", "حالة الاستخدام، بقواعد من <code>packages/domain</code>"), ("data", "<code>infrastructure/</code>", "SQL على جداول الوحدة، ومحوّلات القنوات")], ["يستدعي", "يستعمل"]).replace('class="flow"', 'class="flow labeled"'), "مخطط 3-3", "طبقات الوحدة. التطبيق والبنية لا يعرفان HTTP، والمسار لا يكتب SQL.") + '''
<h3>كيف فرضت الحدود</h3>
<div class="prose"><p>كتبت قيد الحدود في ADR-0001 يوم 5 ديسمبر كلاماً: لا تصل وحدة إلى جداول وحدة أخرى. وبعد تسعة أيام راجعت الشيفرة بمنظور Clean Architecture، فوجدت القيد قد تآكل: خمس كتابات في جداول وحدات أخرى، وقواعد القفل موزعة على ثلاث وحدات، ودائرتا استيراد، ومكتبة منصة الاستضافة داخل وحدة الإشعارات. فكتبت ADR-0016، وحوّلت القيد إلى اختبارات تقرأ الشيفرة نصاً، فلا تحتاج قاعدة بيانات، ويرفض الفحص الآلي المخالفة قبل أن أراها:</p></div>
''' + table(["الفحص","ما يمنعه"], [
        ["لكل جدول مالك واحد","جدولاً جديداً لم يُسجَّل في خريطة الملكية"],
        ["لا كتابة في جدول وحدة أخرى","تعديل بيانات وحدة من خارجها"],
        ["وحدة القراءة لا تكتب","أن تغيّر <code>insights</code> أي بيانات"],
        ["الاستيراد عبر <code>index.ts</code> فقط","الوصول إلى ملفات وحدة أخرى من الداخل"],
        ["التطبيق والبنية لا يعرفان HTTP","استيراد <code>hono</code> أو طبقة <code>http</code> من الداخل"],
        ["حزمة القواعد لا تعتمد على شيء خارجها، ولا دوائر فيها","تلوث <code>packages/domain</code>"],
        ["الشاشات والخادم لا يستورد أحدهما من الآخر","خلط الطرفين"],
        ["لا سؤال عن الدور باسمه","<code>user.role === \"manager\"</code> بدل <code>authorize</code>"],
        ["وحدات الأعمال لا تستدعي الإشعارات","إشعاراً لا يأتي من حدث"],
        ["مكتبة المنصة في محوّلها وحده","<code>web-push</code> خارج محوّله، أو <code>process.env</code> خارج <code>config.ts</code>"],
    ]) + '''<div class="prose"><p>والإشعار لا تستدعيه وحدة الأعمال: تعلن حدثاً بالماضي داخل معاملتها، مثل <code>WeekSubmitted</code>، ووحدة الإشعارات تقرر من يُبلَّغ وبأي نص وعبر أي قناة. فإضافة قناة، أو دور يُبلَّغ، لا تفتح وحدة الأسبوع ولا الشهر.</p></div>
''' + fig(flow([("sys", "وحدة الأسبوع", "تحفظ الكشف المرفوع"), ("data", "<code>WeekSubmitted</code>", "الفرع والحلقة والأسبوع ونسبة الحضور"), ("sys", "وحدة الإشعارات", "تختار المستلمين والنص"), ("ext", "الصندوق وWeb Push", "الصندوق هو المرجع")], ["تعلن", "يصل إلى", "ترسل"]).replace('class="flow"', 'class="flow labeled"'), "مخطط 3-4", "من الحدث إلى الإشعار. الحدث وقائع فقط: لا نص عربي ولا مستلمين ولا روابط."))

    # 3.5
    s.append('''<h2 id="s5"><span class="n">3.5</span>تصميم البيانات</h2>
<div class="prose">
<p>صممت البيانات في الأسبوع الأول على ثلاثة مستويات، مفاهيمي ومنطقي وفيزيائي، ورسمت لها ثلاثة مخططات في <a href="../03-design/LLD/02-data-model.md">نموذج البيانات</a>. والمرجع اليوم الترحيلات لا المخططات: ملفات SQL مرقّمة في <code>db/migrations/</code>، لا يُعدَّل منها ما طُبّق، وكل تغيير في الجداول ترحيل جديد.</p>
<p>أنشأت الترحيلات الثمانية عشر 34 جدولاً، وحذف الترحيل 0009 منها <code>supervisor_branches</code> حين صار ربط المستخدم بفروعه عاماً لكل دور. فالفرع الرئيسي، وآخر ترحيل فيه 0017، فيه 32 جدولاً، و33 مع ترحيل المراقبة الذي لم يُدمج بعد. هكذا نمت البيانات:</p>
</div>
''' + table(["الترحيل","ما أضافه","جداول جديدة"], [
        ["0001","النواة: الفروع، والحسابات، والمعلمون، والحلقات، والطلاب، والأسبوع، وسجل العمليات","13"],
        ["0002","التقرير الشهري، والإشعارات، وعدم تكرار الأوامر","4"],
        ["0003","القفل عند الرفع، وطلب التعديل","1"],
        ["0004","تاريخ تغيّر حالة الطالب، وتذكير المشرف","—"],
        ["0005","إغلاق الوصول العام: RLS على كل جدول","—"],
        ["0006","مشرف واحد لكل فرع","—"],
        ["0007","أرقام الآيات في الحفظ والمراجعة","—"],
        ["0008","بداية كل فرع في النظام، ومتى يصير تقريره رسمياً","—"],
        ["0009","الأدوار والأذونات، وحذف <code>supervisor_branches</code>","4"],
        ["0010","سجل وحدات الموضع","1"],
        ["0011","قنوات الإشعار وسجل التسليم","2"],
        ["0012","الإشعارات اليدوية","1"],
        ["0013","دور المعلم ونطاقه بحلقاته","1"],
        ["0014","تهيئة حساب المعلم، ومسارات الحفظ، ووحدة الصفحة","2"],
        ["0015","إعداد تغيير كلمة المرور","—"],
        ["0016","الحضور والتسميع اليومي","4"],
        ["0017","سلّم التقدير، وأنواع التسميع","—"],
        ["0018","أحداث المراقبة، في فرع لم يُدمج","1"],
    ]) + '''<h3>من القاعدة إلى القيد</h3>
<div class="prose"><p>كل قاعدة مجال أفرضها مرتين: في حزمة القواعد التي تعمل على الجوال والخادم، ثم قيداً في القاعدة نفسها بوصفه خط الدفاع الأخير. أمثلة:</p></div>
''' + table(["القاعدة","في حزمة القواعد","في القاعدة"], [
        ["R4 لا يُحذف طالب","—","مُشغّل <code>students_no_delete</code> يرفض الحذف"],
        ["R6 الغياب والعذر لا يتجاوزان أيام الانعقاد","<code>validateWeeklyEntry()</code>","مُشغّل <code>weekly_records_days</code>"],
        ["R7 الموضع سورة أو جزء، والآيتان معاً أو لا شيء","<code>isValidRange()</code>","قيود <code>check</code> على الوحدة والحدود والآيات"],
        ["R12 سجل واحد لكل حلقة في كل أسبوع","—","<code>unique (circle_id, week_start)</code>، ومفتاح عدم التكرار فريد"],
        ["R16 الكشف يُقفل لحظة رفعه","<code>sheetState()</code>","<code>locked_at</code> قيمته الافتراضية وقت الرفع"],
        ["R17 الأسبوع يبدأ السبت","<code>weekStartOf()</code>","<code>check</code> على يوم <code>week_start</code>"],
        ["R20 طلب تعديل واحد معلّق لكل كشف","<code>EDIT_FIELDS</code>","فهرس فريد جزئي على الطلبات المعلّقة"],
    ]) + '''<h3>قرارات في البيانات</h3>
''' + table(["القرار","السبب"], [
        ["رقم الطالب هو المعرّف نفسه، ويبدأ من 1001","رقم واحد يُطبع في الكشف ويُستعمل في Excel، وأربع خانات تميزه عن الأعداد الصغيرة"],
        ["أيام الانعقاد تُحفظ مع كل أسبوع","تغيّرها لاحقاً لا يغيّر الأسابيع السابقة"],
        ["الحالة نص مقيّد بـ <code>check</code> لا نوع تعداد","إضافة قيمة ترحيل بسيط يعمل عند كل مزوّد"],
        ["رمز الجلسة يُخزَّن مجزّأً بـ sha256","تسرّب القاعدة لا يكشف رموز الدخول"],
        ["لا امتدادات PostgreSQL","يعمل في Supabase وPGlite وأي مزوّد آخر"],
        ["RLS مفعّلة على كل جدول دون سياسات","لا يقرأ صفاً إلا مالك الجداول، وهو الخادم"],
    ]) + note("warn", "طلب الدمج الذي فيه ترحيل له ترتيب لا أتجاوزه: نسخة احتياطية، ثم تجربة الاسترجاع، ثم تطبيق الترحيل بنفسي، ثم الدمج. لأن Vercel ينشر الشيفرة ولا يطبّق الترحيلات."))

    # 3.6
    s.append('''<h2 id="s6"><span class="n">3.6</span>الواجهة البرمجية</h2>
<div class="prose"><p>الواجهة البرمجية JSON عبر HTTPS، ومساراتها موزعة على الوحدات، وكل وحدة تسجّل مساراتها في <code>http/routes.ts</code>:</p></div>
''' + table(["الوحدة","المسارات","أمثلة"], [
        ["الهوية","7","<code>POST /auth/login</code>، <code>GET /me</code>"],
        ["الأذونات","3","<code>PUT /admin/roles/:code</code>"],
        ["الهيكل","13","<code>PUT /branches/:id/launch</code>، <code>POST /admin/circles</code>"],
        ["الطلاب","11","<code>POST /students/:id/transfer</code>، <code>POST /admin/roster/:circleId/commit</code>"],
        ["الأسبوع","7","<code>PUT /weeks</code>، <code>POST /edit-requests/:id/decide</code>"],
        ["اليومي","6","<code>PUT /daily/attendance</code>"],
        ["الشهر","6","<code>POST /monthly/approve-sound</code>"],
        ["الإشعارات","12","<code>GET /notifications</code>، <code>POST /announcements</code>"],
        ["القراءة","10","<code>GET /sync/bootstrap</code>، <code>GET /insights</code>"],
        ["المراقبة","2","<code>GET /admin/ops</code>"],
    ]) + '''<div class="prose">
<ul>
  <li><strong>المصادقة برمز:</strong> يرسل التطبيق رمز الجلسة في ترويسة <code>Authorization: Bearer</code>، والخادم يحفظه مجزّأً ومدته 30 يوماً.</li>
  <li><strong>الإذن قبل البيانات:</strong> كل مسار يبدأ بـ <code>authorize(user, "week.submit")</code> بالإذن الذي يحتاجه، ثم يصفّي بنطاق المستخدم، قبل أي قراءة أو كتابة.</li>
  <li><strong>الأخطاء بالعربية:</strong> كل خطأ رمز ثابت (<code>FORBIDDEN</code>، <code>CONFLICT</code>، …) ورسالة عربية يفهمها المستخدم، ومعه تفصيل لكل طالب أو سطر في أخطاء التحقق.</li>
  <li><strong>عدم التكرار:</strong> أمر رفع الأسبوع واليوم يحمل مفتاحاً يولّده الجهاز. وإن وصل المفتاح مرة ثانية أعاد الخادم النتيجة الأولى ولم يكرر شيئاً.</li>
  <li><strong>الحدود:</strong> قائمة مسموحة للأصول في CORS، وحد لحجم الطلب يتسع لملف Excel بحجم 2 ميغابايت.</li>
</ul>
</div>''')

    # 3.7
    s.append('''<h2 id="s7"><span class="n">3.7</span>العمل دون اتصال والمزامنة</h2>
<div class="prose"><p>المشرف يُدخل الأسبوع في القرية والإنترنت قد ينقطع أياماً. فالجوال يحفظ كل شيء أولاً، ويرسل حين يجد اتصالاً:</p></div>
''' + fig(flow([("sys", "المسودة", "تُحفظ في الجوال عند كل تعديل"), ("data", "الطابور", "الرفع أمر واحد بالأسبوع كاملاً ومفتاحه"), ("sys", "الخادم", "يتحقق ويحفظ في معاملة واحدة"), ("ext", "النتيجة", "قُبل، أو رُفض والسبب بالعربية")], ["رفع", "بالاتصال", "يرد"]).replace('class="flow"', 'class="flow labeled"'), "مخطط 3-5", "رحلة الكشف من الجوال إلى الخادم.") + '''<div class="prose">
<ul>
  <li><strong>المسودة لا تُرسل.</strong> تبقى في IndexedDB حتى يضغط المشرف «رفع». وما دخل الطابور يصير للعرض فقط، لأنه قد يكون وصل الخادم.</li>
  <li><strong>الإرسال بالترتيب</strong>، أمراً بعد أمر، عند عودة الاتصال. والمفتاح يمنع التكرار إن انقطع الاتصال بعد وصول الأمر وقبل الرد.</li>
  <li><strong>الرفض لا يضيع.</strong> إن كان الأسبوع مقفلاً أو فشل التحقق، يبقى الأمر ظاهراً بسببه ولا يُعاد إرساله، فيصحّح المشرف ويرفع من جديد. وإن رُفع الكشف من جهازين قُبل الأول وأُخبر الثاني بالسبب.</li>
  <li><strong>الطابور لصاحبه.</strong> لا يُرسل أمر بجلسة مستخدم آخر على الجهاز نفسه. وإن انتهت الجلسة طُلب الدخول ولم يُمس شيء من الطابور.</li>
  <li><strong>السحب:</strong> يحمّل الجوال بيانات فروع المستخدم وحدها عند فتح التطبيق، والعودة إليه، وعودة الاتصال، وكل 5 دقائق والشاشة مفتوحة إلا شاشة الإدخال، وعند الضغط على «محدّث».</li>
</ul>
<p>ولليومي طابور مثله لحضور المعلم وتسميعه، تمر فيه حالة كل يوم بخمس مراحل:</p>
</div>
''' + fig(flow([("ext", "محفوظ", "في الجهاز فقط"), ("data", "في الطابور", "ينتظر الاتصال"), ("sys", "يُرسل", "الآن"), ("sys", "رُفع", "وصل الخادم")]), "مخطط 3-6", "مراحل يوم المعلم في الطابور. والمرحلة الخامسة «رُفض» تعيده إلى المعلم ليصحّحه."))

    # 3.8
    D, H, X = B("done", "منجز"), B("part", "جزئي"), B("need", "لم يبدأ")
    s.append('''<h2 id="s8"><span class="n">3.8</span>الأمن والخصوصية</h2>
<div class="prose">
<p>بنيت الأمن على مبدأين: الخادم وحده يقرر من يرى ماذا، والبيانات لا تخرج إلا إلى من يحتاجها.</p>
<ul>
  <li><strong>المصادقة:</strong> حسابات ينشئها مسؤول النظام دون تسجيل ذاتي. كلمات المرور مجزّأة بـ scrypt المدمجة في Node، والجلسة رمز عشوائي يُحفظ مجزّأً. وبعد خمس محاولات فاشلة خلال عشر دقائق يُقفل الدخول ربع ساعة، وبعد عشر متتالية ساعة، ولكل عنوان شبكة حد منفصل.</li>
  <li><strong>إبطال الجلسات:</strong> تغيير كلمة المرور أو إيقاف الحساب يُبطل جلساته، والحساب الموقوف لا تُقبل جلسته.</li>
  <li><strong>التفويض:</strong> بالإذن والنطاق معاً في كل مسار، ولكل مسار اختبار للمسموح والممنوع. وفحص آلي يمنع السؤال عن الدور باسمه.</li>
  <li><strong>القاعدة:</strong> المتصفح لا يتصل بـ Supabase. والترحيل 0005 فعّل RLS على كل جدول دون سياسات وسحب صلاحيات المفتاح العام، واختبار يفشل إن فُتح جدول له.</li>
  <li><strong>تقليل البيانات:</strong> الجوال لا يستلم إلا بيانات فروع صاحبه، وتقرير الداعمين يُبنى من أرقام مجمّعة لا يقرأ مسارها الأسماء أصلاً.</li>
  <li><strong>Excel:</strong> حد 2 ميغابايت، و<code>.xlsx</code> فقط، والقالب الصادر من النظام فقط، ورفض الخانات ذات المعادلة أو الخطأ.</li>
</ul>
<p>وهذه حالة الضوابط المطلوبة قبل إدخال بيانات حقيقية، كما راجعتها في الشيفرة يوم 23 ديسمبر 2026:</p>
</div>
''' + table(["الضابط","الحالة","الملاحظة"], [
        ["التحقق من شهادة TLS لقاعدة البيانات",X,"الاتصال مشفّر، لكن دون التحقق من الشهادة"],
        ["HTTPS إلزامي",D,"تفرضه Vercel وGitHub Pages"],
        ["تحديد محاولات الدخول",D,"التنبيه عند القفل ينتظر المراقبة"],
        ["رؤوس الأمان وسياسة CSP",X,"لا رؤوس في الخادم، ولا CSP في الواجهة"],
        ["إبطال الجلسات عند تغيير كلمة المرور والإيقاف",D,"—"],
        ["فصل حساب التشغيل عن حساب الترحيل والنسخ",X,"اتصال واحد للجميع"],
        ["نسخ مشفّر يومي واستعادة تجريبية ناجحة",X,"النسخ يدوي قبل الترحيلات فقط"],
        ["اختبار الوصول العام في الفحص الآلي",D,"—"],
        ["اختبارات التفويض لكل دور ونطاق",H,"تعمل في 11 ملفاً، ولا فحص يضمن اختبار الممنوع لكل مسار جديد"],
        ["فحص Excel وحقن الصيغ",H,"ينقص اختبار أن <code>=1+1</code> يُصدَّر نصاً لا معادلة"],
        ["<code>npm audit</code> وفحص الأسرار",X,"—"],
        ["خطة الاستجابة للحوادث ومسؤولها",H,"الخطوات مكتوبة، والمسؤول لم يُسمَّ"],
    ]) + note("risk", "خمسة ضوابط لم تبدأ، وأخطرها النسخ الاحتياطي: الخطة المجانية لا تنسخ شيئاً. لذلك لا تدخل بيانات حقيقية إلى النظام قبل إكمالها. التفصيل في <a href=\"../03-design/HLD/07-cross-cutting-security.md\">استراتيجية الحماية</a>."))

    # 3.9
    s.append('''<h2 id="s9"><span class="n">3.9</span>تجربة المستخدم</h2>
<div class="prose">
<p>بدأت شاشة الإدارة الأولى من البيانات المتاحة: بطاقة لكل فرع فيها كل أرقامه، فكانت المديرة تقرأ ثمانية أرقام لتعرف أن فرعاً واحداً متأخراً. وهي تحتاج قبل ذلك جواب سؤال واحد: هل يحتاج شيء تدخّلي الآن؟ فصرت أصمم لكل دور بهذا الترتيب:</p>
</div>
''' + fig(flow([("ext", "المهمة", "ما يفعله المستخدم"), ("sys", "القرار", "ما يجب أن يقرره"), ("data", "المعلومة", "ما يحتاجه ليقرر"), ("sys", "المكان", "أين تظهر وبأي ترتيب")]), "مخطط 3-7", "من المهمة إلى الشاشة. وما لا يخدم قراراً لا يظهر في الشاشة الأولى.") + '''
<h3>التنقل لكل دور</h3>
<div class="prose"><p>من ثلاثة أقسام إلى خمسة في الشريط السفلي لكل دور، ومستويان فقط: القسم ثم صفحة داخله. والأقسام بأسماء المهام لا بأسماء البيانات:</p></div>
''' + table(["الدور","الأقسام بالترتيب","ملاحظة"], [
        ["المشرف","الرئيسية · حلقاتي · الطلاب · التقارير","ويُضاف «اليوم» لحساب نطاقه حلقات بعينها لا فروع"],
        ["المديرة","الرئيسية · الإحصاء · الطلاب · التقارير","والإشعارات جرس في الشريط العلوي"],
        ["مسؤول النظام","الرئيسية · الفروع · الأشخاص · الإعدادات","يجهّز ويرفع الكشوف الأولى، ولا تقارير له"],
        ["المعلم","الرئيسية · اليوم · طلابي","عمله يومي، فلا ذكر للأسبوع في شاشاته"],
    ]) + '''<h3>نظام التصميم</h3>
<div class="prose">
<ul>
  <li><strong>الطابع:</strong> هادئ ووقور، من هوية المركز: ورق، وحبر بني، وذهب. والنجمة الثمانية علامة لحالة أسبوع الحلقة فقط: مفرّغة لم يُرفع، وممتلئة رُفع، ومعها صح اعتُمد شهره.</li>
  <li><strong>الخط:</strong> Cairo محفوظ في التطبيق ليعمل دون اتصال، وحجم النص المقروء لا يقل عن 16. والأرقام لاتينية بعرض ثابت لتتحاذى في الجداول وتطابق Excel.</li>
  <li><strong>اللون:</strong> الشاشات تستعمل رموز الدلالة فقط (<code>--surface</code>، <code>--tone-warn</code>…)، فتغيّر الهوية يكون في ملف واحد. ولا لون وحده للدلالة، بل لون وكلمة.</li>
  <li><strong>النص:</strong> تسميات قصيرة وشارات وأيقونات تدل على الوظيفة، دون جمل شرح أو تلميحات في الشاشات.</li>
  <li><strong>القاعدة الأولى:</strong> ما لم يُوثَّق في <a href="../03-design/ux/design-system.md">نظام التصميم</a> لا يُستعمل، واللون أو المكوّن الجديد يُضاف إليه في الطلب نفسه.</li>
</ul>
</div>''')

    # 3.10
    s.append('''<h2 id="s10"><span class="n">3.10</span>تصاميم الشاشات</h2>
<div class="prose"><p>لكل شاشة جديدة أعدّ صورة واحدة فيها أربعة أشكال مرقمة، ولكل شكل مزاياه وعيوبه ودرجته. أختار واحداً أو أجمع بين اثنين، ثم يُبنى، ثم أصوّر الشاشة المنفذة وأراجعها قبل اعتمادها:</p></div>
''' + fig(f'<a href="../03-design/screens/roles/options.png"><img class="wide" src="../03-design/screens/roles/options.png" alt="أربعة أشكال مقترحة لشاشة الأدوار" loading="lazy" width="1780" height="1212"></a>', "صورة 3-1", "الأشكال الأربعة لشاشة «الأدوار». اخترت الجمع بين الأول والرابع.") + table(["الشاشة","ما اخترته","لماذا"], [
        ["الأدوار","الشكلان 1 و4 معاً: بطاقة لكل دور، وصفحة الدور «يستطيع / لا يستطيع»","نمط الحسابات نفسه، فلا يتعلم المسؤول شيئاً جديداً. خففت النص بعد البناء إلى شارات"],
        ["حسابي","الشكل 1: بطاقة الهوية","كل بيانات المستخدم بنظرة واحدة، بشارات لا جمل"],
        ["أذونات الحساب","الشكل 3: مفتاح لكل صلاحية","كإعدادات الجوال، ونقطة ذهبية حيث يختلف الحساب عن دوره"],
        ["إرسال إشعار","الشكلان 1 و4 معاً: ثلاث خطوات، وتبويبا الوارد والمرسَل","عدد المستلمين ظاهر قبل الإرسال، و«من قرأ» في مكانه الطبيعي"],
        ["حالة الفرع","الشكل 3: كل الفروع في قائمة واحدة","المديرة ترى كل فرع في مرحلته وإجراءه بجانبه"],
        ["مراقبة النظام","الشكل 1: بطاقة صحة ثم صفوف","يجيب «هل النظام سليم؟» بنظرة. في فرع لم يُدمج"],
    ]) + shots(AR, [
        ("roles/screens/2-role-supervisor.png", "الأدوار", "صفحة دور المشرف", "صفحة دور المشرف كما بُنيت"),
        ("account/screens/1-supervisor.png", "حسابي", "حساب مشرف", "صفحة حسابي لمشرف"),
        ("account-permissions/screens/1-as-role.png", "أذونات الحساب", "مفتاح لكل صلاحية", "نافذة أذونات الحساب"),
        ("announcements/screens/1-compose.png", "إرسال إشعار", "الخطوات الثلاث", "نموذج إرسال إشعار"),
        ("ops-monitoring/screens/2-health.png", "مراقبة النظام", "صحة النظام", "صفحة صحة النظام"),
    ]) + '''<div class="prose"><p>البيانات في كل الصور وهمية. وكل الأشكال والصور في <a href="../03-design/screens/">مجلد الشاشات</a>.</p></div>''')

    # 3.11
    s.append('''<h2 id="s11"><span class="n">3.11</span>نقاط التوسع</h2>
<div class="prose"><p>قبل أن أبدأ النسخة الثانية سألت نفسي: ما التغييرات التي أعرف أنها قادمة؟ ووجدت أربعة، كل واحد منها كان سيفتح ست وحدات أو أكثر. فجعلت لكل واحد نقطة توسع في ADR-0017، حتى يصير التغيير ملفاً جديداً أو صفاً في جدول:</p></div>
''' + table(["النقطة","كان","صار","التوسع يعني"], [
        ["الإذن","فحص اسم الدور في كل مسار","<code>authorize(user, \"week.submit\")</code>، والإذن الفعلي أذونات الدور، مع ما مُنح للحساب وما سُحب منه","إذناً جديداً في <code>access.ts</code>"],
        ["الأدوار","ثلاثة أدوار ثابتة في الشيفرة","جدول <code>roles</code>: مساحة العمل ونطاق البيانات لكل دور","صفاً جديداً يضيفه مسؤول النظام من شاشة «الأدوار»"],
        ["قنوات الإشعار","Web Push مستورد داخل وحدة الإشعارات","منفذ <code>NotificationChannel</code> بمحوّلين: Web Push يعمل، والبريد جاهز ومعطّل","محوّلاً جديداً في <code>channels/</code>"],
        ["وحدات الموضع","السورة والجزء مثبتان في قيود الجداول","سجل في <code>units.ts</code> وجدول <code>position_units</code>","وحدة جديدة في السجل، كالصفحة"],
    ]) + '''<div class="prose"><p>ولكل نقطة سيناريو في <code>extension-points.test.ts</code> يثبت أن التغيير يتم دون فتح وحدات الأعمال، وفحوص لياقة تمنع عودة الطريقة القديمة. ودخل المعلم بعد ذلك دوراً جديداً عبر هذه النقاط نفسها.</p></div>
''' + note("info", "ما بقي مفتوحاً: الصفحة وحدةً للحفظ تحتاج جدول صفحات المصحف واختيار طبعته، وشاشة تفضيل القنوات لم تُبنَ مع أن مسارها موجود، وما فشل تسليمه يُسجَّل ولا يُعاد إرساله بعد.") + '''
''')

    s.append(pager(AR, 3, "2 · تحليل المتطلبات", "4 · التنفيذ") + '''
<footer class="foot">
  <span>المصادر: <a href="../03-design/ADR/README.md">سجل القرارات</a> · <a href="../03-design/HLD/08-modular-monolith.md">هيكلة الوحدات</a> · <a href="../03-design/HLD/07-cross-cutting-security.md">استراتيجية الحماية</a> · <a href="../03-design/LLD/02-data-model.md">نموذج البيانات</a> · <a href="../03-design/ux/ux-research-and-ia.md">هندسة المعلومات</a></span>
  <span>الحدود: <code>apps/api/test/boundaries.test.ts</code></span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="System design · Halaqat Tracker Documentation",
 toc=["Design principles and constraints","Architecture","Decision log","Modules and components","Data design","The API","Offline work and sync","Security and privacy","User experience","Screen designs","Extension points"],
 tiers=dict(
  device=("The user's phone or computer", [("sys", "PWA", "React and Vite, screens for each role"), ("data", "IndexedDB", "Drafts, the upload queue, latest data"), ("sys", "Service Worker", "Opens the app offline")]),
  l1="HTTPS · JSON · session token",
  server=("Vercel · one function", [("sys", "Hono server", "Routing, session, permission"), ("sys", "Ten modules", "Each owns its tables"), ("sys", "Rules package", "The same code that runs on the phone")]),
  l2="SQL over TLS",
  db=("Supabase", [("data", "PostgreSQL", "The source of truth, reached only by the server")]),
  side=[("GitHub Pages", "Serves the front-end files"), ("Browser push service", "Alerts the phone when the app is closed"), ("GitHub Actions", "Automated checks on every pull request")],
 ),
)

def en_body():
    s = []
    s.append('''<p class="eyebrow">Chapter 3 · 5 to 17 December 2026, and what changed after</p>
<h1>System design</h1>
<p class="lead">This chapter covers how I decided the shape of the system before writing its code, then how I enforced that shape in the code so it wouldn't erode with every new feature: the architectural style, the decisions and their reasons, the modules and what they own, data and security, and the interface each role sees.</p>
<dl class="facts">
  <div><dt>Decisions</dt><dd>13 architecture decisions, 12 accepted</dd></div>
  <div><dt>Server</dt><dd>10 modules · 77 routes</dd></div>
  <div><dt>Data</dt><dd>32 tables in 17 migrations</dd></div>
</dl>''')

    s.append('''<h2 id="s1"><span class="n">3.1</span>Design principles and constraints</h2>
<div class="prose"><p>Before making any decision I wrote down the constraints I can't change, because every later decision is measured against them:</p></div>
''' + table(["Constraint","Source","Effect on the design"], [
        ["Close to zero cost; the center is a charity with no income","NFR-08","One server and one database on free plans, no paid service"],
        ["One technical person, and that's me","D-10","As few moving parts as possible, one language on both sides"],
        ["Weak internet and power cuts in the villages","S-05, NFR-01","Offline work for up to 7 days, sending on its own with no duplicates"],
        ["Personal Android phones, version 9 or later","A-12","A web app installed from the browser, no app store"],
        ["Users with limited technical experience","NFR-04, NFR-05","Entry by picking, not typing; learnable in one session"],
        ["Data about children and families","ASR-07","Only the server reaches the database; the donor report holds totals only"],
        ["Fully Arabic, right to left","NFR-03","An RTL interface, and printing from the browser because it shapes Arabic correctly"],
    ]) + '''<div class="prose">
<p>These constraints gave me the principles I come back to with every decision:</p>
<ul>
  <li><strong>A rule is written once,</strong> in the <code>packages/domain</code> package, so the phone (offline), the server and the Excel reader all run the same code.</li>
  <li><strong>The server has the final word.</strong> The interface makes entry easier and warns early; only the server accepts or rejects. The browser never talks to the database.</li>
  <li><strong>The simplest thing that works.</strong> I add a layer only where something has actually changed, or where a written requirement says it will.</li>
  <li><strong>Every part can move.</strong> Standard PostgreSQL and a plain Node server, so any part can go to another provider by changing settings alone.</li>
  <li><strong>Decisions are written down.</strong> Every major decision has an ADR with its reasons and alternatives, and it only becomes “accepted” when I explicitly decide. I don't write numbers I haven't measured.</li>
  <li><strong>Boundaries are checked automatically.</strong> Whatever I agree on in the documents I turn into a test that fails when I break it.</li>
</ul>
</div>''')

    s.append('''<h2 id="s2"><span class="n">3.2</span>Architecture</h2>
<div class="prose">
<p>I chose a modular monolith: one server deployed as a single unit, divided inside into modules by domain, with one database. I compared it with a ready-made backend such as Firebase and with a low-code platform such as AppSheet. The ready-made backend spreads the logic across the client, security rules and cloud functions; the low-code platform can't guarantee an Excel template with locked cells or a fast Arabic interface. I didn't evaluate microservices at all: there are no separate teams and no load that calls for them.</p>
<p>At run time the system has three parts: a progressive web app (PWA) on the user's phone or computer, an API server, and a PostgreSQL database.</p>
</div>
''' + fig(tiers(EN), "Figure 3-1", "Context and containers. A dashed frame is a runtime boundary; grey is an outside service. The only way to the database goes through the server.") + '''
<h3>Deployment</h3>
''' + table(["Part","Where","Cost","Worth knowing"], [
        ["Code","Public GitHub repository","Free","No secrets and no real data in it"],
        ["Front end","GitHub Pages","Free","Static files; updates arrive when online"],
        ["Server","Vercel, Hobby plan","Free","Non-commercial use only, 30-second function timeout, doesn't run migrations"],
        ["Database","Supabase, free plan","Free","500 MB, no automatic backups, pauses after a week without activity"],
        ["Automated checks","GitHub Actions","Free within quota","Type checks, tests, build and screen tests"],
        ["Local development","PGlite","—","PostgreSQL inside the process when <code>DATABASE_URL</code> is empty"],
    ]) + note("info", "The first decision put the server on Render. On the day I set it up, Render asked for a credit card I don't have, so I moved it to Vercel, which only needs a phone number. Only the build file changed in the code, because the server relies on nothing specific to any provider."))

    A, P = B("done", "Accepted"), B("part", "Proposed")
    s.append('''<h2 id="s3"><span class="n">3.3</span>Decision log</h2>
<div class="prose"><p>I recorded every major decision as an ADR using one template: the decision first, then the context, the alternatives I actually evaluated, the consequences and when to revisit it. A record starts as “proposed” and only becomes “accepted” when I explicitly decide. These are the thirteen decisions:</p></div>
''' + table(["ADR","Decision","Why","What I rejected","Status"], [
        ["0001","Modular monolith","Rules in one place, fewest parts for one person","A ready-made backend (BaaS), a low-code platform",A + "<small>5 December</small>"],
        ["0002","One progressive web app for every role","One codebase, no app store, updates arrive on their own","A native Android app. A native wrapper stays as a fallback if the browser wipes data",A],
        ["0003","An upload queue of whole weeks with an idempotency key; the server has the final word","Matches the real unit of work: “submit a circle's week”","Row-by-row delta sync",A],
        ["0004","Relational database, PostgreSQL","The engine enforces the constraints: a unique number, one record per student per week","A document store such as Firestore",A],
        ["0005","Free Supabase, used as standard PostgreSQL","Free, and moves by copying data and changing the connection string","Supabase's own services: Auth, Realtime, the REST API",A],
        ["0006","Accounts created by the admin, long sessions, authorization on the server","No third party and no cost; entry continues offline","SMS codes, Google sign-in",A + "<small>Amended by 0017</small>"],
        ["0007","An in-app inbox as the record, Web Push as an extra","The director's decision: notices inside the system, at no cost","WhatsApp and SMS, out of scope",A],
        ["0008","Position as surah or juz, with optional verses for a single surah","Teachers write verses, and a long surah made a student look “not progressing”","Mandatory verses everywhere",A + "<small>8 December</small>"],
        ["0012","Excel on the server with exceljs, PDF from browser printing","A full browser is too heavy for a free server","Server-side PDF with an embedded browser",P + "<small>Implemented</small>"],
        ["0013","TypeScript on both sides, with a shared rules package","A rule is written once and runs in three places","A Python or PHP server, Next.js",A],
        ["0015","Public GitHub, front end on GitHub Pages, server on Vercel","Free, professional, and starts from GitHub","Render, which asked for a credit card",A + "<small>Amended the same day</small>"],
        ["0016","Module boundaries checked by tests, one owner per table, ports in four places","The constraint in 0001 had started to erode: five writes into other modules' tables","Keeping the written agreement, full Clean Architecture, a database schema per module",A + "<small>15 December</small>"],
        ["0017","Four extension points: permissions, roles as data, notification channels, position units","Four expected changes would have caused chains of edits","Building only the notification port",A + "<small>17 December</small>"],
    ]) + '''<div class="prose">
<p>I reserved numbers 0009 to 0011 and 0014 for detailed-design decisions and never wrote them: I started building before the detailed-design documents were finished, and the code and migrations settled those questions. The export decision, 0012, is still “proposed” in its record even though it's implemented, because I haven't measured its speed and memory on Vercel yet.</p>
<p>The full index and every decision in full are in the <a href="../../03-design/ADR/README.md">decision log</a> (Arabic).</p>
</div>''')

    s.append('''<h2 id="s4"><span class="n">3.4</span>Modules and components</h2>
<div class="prose">
<p>The server has ten modules in <code>apps/api/src/modules/</code>. Each module owns its tables and nobody else writes to them. A module that needs a change in another module's table asks for it through a function that module exports from <code>index.ts</code>, inside the same transaction.</p>
</div>
''' + fig(mods("en"), "Figure 3-2", "The ten modules, the tables each one owns, and their route counts. Every module appends to <code>audit_log</code> and none edits it; only migrations write <code>position_units</code>.") + '''
<h3>Inside a module</h3>
<div class="prose"><p>Each module has three layers, and dependencies only point inward:</p></div>
''' + fig(flow([("sys", "<code>http/routes.ts</code>", "Reads the request, checks permission and scope"), ("sys", "<code>application/</code>", "The use case, with rules from <code>packages/domain</code>"), ("data", "<code>infrastructure/</code>", "SQL on the module's tables, channel adapters")], ["calls", "uses"]).replace('class="flow"', 'class="flow labeled"'), "Figure 3-3", "A module's layers. Application and infrastructure know nothing about HTTP, and routes write no SQL.") + '''
<h3>How I enforced the boundaries</h3>
<div class="prose"><p>I wrote the boundary rule into ADR-0001 on 5 December as plain words: no module touches another module's tables. Nine days later I reviewed the code through a Clean Architecture lens and found the rule had eroded: five writes into other modules' tables, the lock rules spread over three modules, two import cycles, and the hosting platform's library inside the notifications module. So I wrote ADR-0016 and turned the rule into tests that read the code as text. They need no database, and CI rejects a violation before I even see it:</p></div>
''' + table(["Check","What it prevents"], [
        ["Every table has exactly one owner","A new table missing from the ownership map"],
        ["No writes to another module's table","Changing a module's data from outside it"],
        ["The read module writes nothing","<code>insights</code> changing any data"],
        ["Imports only through <code>index.ts</code>","Reaching into another module's files"],
        ["Application and infrastructure don't know HTTP","Importing <code>hono</code> or the <code>http</code> layer from inside"],
        ["The rules package depends on nothing outside it and has no cycles","Polluting <code>packages/domain</code>"],
        ["Screens and server never import from each other","Mixing the two sides"],
        ["No checking a role by name","<code>user.role === \"manager\"</code> instead of <code>authorize</code>"],
        ["Business modules don't call notifications","A notice that doesn't come from an event"],
        ["A platform library stays in its adapter","<code>web-push</code> outside its adapter, or <code>process.env</code> outside <code>config.ts</code>"],
    ]) + '''<div class="prose"><p>Business modules don't call notifications either. They announce a past-tense event inside their transaction, such as <code>WeekSubmitted</code>, and the notifications module decides who hears about it, with what text and over which channel. Adding a channel, or another role to notify, doesn't touch the weekly or monthly modules.</p></div>
''' + fig(flow([("sys", "Weekly module", "Saves the submitted sheet"), ("data", "<code>WeekSubmitted</code>", "Branch, circle, week, attendance rate"), ("sys", "Notifications module", "Picks recipients and text"), ("ext", "Inbox and Web Push", "The inbox is the record")], ["announces", "reaches", "sends"]).replace('class="flow"', 'class="flow labeled"'), "Figure 3-4", "From event to notice. An event carries facts only: no Arabic text, no recipients, no links."))

    s.append('''<h2 id="s5"><span class="n">3.5</span>Data design</h2>
<div class="prose">
<p>In the first week I designed the data at three levels, conceptual, logical and physical, and drew three diagrams for them in the <a href="../../03-design/LLD/02-data-model.md">data model</a> (Arabic). Today the reference is the migrations, not the diagrams: numbered SQL files in <code>db/migrations/</code>. An applied migration is never edited, and every table change is a new migration.</p>
<p>The eighteen migrations created 34 tables, and migration 0009 dropped one of them, <code>supervisor_branches</code>, when linking a user to branches became general for every role. So the main branch, whose last migration is 0017, has 32 tables, or 33 with the monitoring migration that hasn't been merged yet. This is how the data grew:</p>
</div>
''' + table(["Migration","What it added","New tables"], [
        ["0001","The core: branches, accounts, teachers, circles, students, the week, the audit log","13"],
        ["0002","The monthly report, notifications, command de-duplication","4"],
        ["0003","Locking on submit, edit requests","1"],
        ["0004","When a student's status changed, supervisor reminders","—"],
        ["0005","Closing public access: RLS on every table","—"],
        ["0006","One supervisor per branch","—"],
        ["0007","Verse numbers in memorization and review","—"],
        ["0008","Each branch's start in the system, and when its report becomes official","—"],
        ["0009","Roles and permissions; dropped <code>supervisor_branches</code>","4"],
        ["0010","The position-unit registry","1"],
        ["0011","Notification channels and the delivery log","2"],
        ["0012","Manual notices","1"],
        ["0013","The teacher role, scoped to their circles","1"],
        ["0014","Teacher account setup, memorization paths, the page unit","2"],
        ["0015","A setting for password changes","—"],
        ["0016","Daily attendance and recitation","4"],
        ["0017","The grade scale, recitation types","—"],
        ["0018","Monitoring events, on an unmerged branch","1"],
    ]) + '''<h3>From rule to constraint</h3>
<div class="prose"><p>I enforce every domain rule twice: in the rules package that runs on the phone and the server, and again as a constraint in the database itself, the last line of defense. Some examples:</p></div>
''' + table(["Rule","In the rules package","In the database"], [
        ["R4 A student is never deleted","—","Trigger <code>students_no_delete</code> rejects deletes"],
        ["R6 Absences plus excuses can't exceed meeting days","<code>validateWeeklyEntry()</code>","Trigger <code>weekly_records_days</code>"],
        ["R7 Position is surah or juz; both verses or neither","<code>isValidRange()</code>","<code>check</code> constraints on unit, bounds and verses"],
        ["R12 One record per circle per week","—","<code>unique (circle_id, week_start)</code>, and a unique idempotency key"],
        ["R16 A sheet locks the moment it's submitted","<code>sheetState()</code>","<code>locked_at</code> defaults to the submit time"],
        ["R17 The week starts on Saturday","<code>weekStartOf()</code>","A <code>check</code> on the day of <code>week_start</code>"],
        ["R20 One pending edit request per sheet","<code>EDIT_FIELDS</code>","A partial unique index on pending requests"],
    ]) + '''<h3>Data decisions</h3>
''' + table(["Decision","Reason"], [
        ["The student number is the ID itself, starting at 1001","One number printed on the sheet and used in Excel; four digits set it apart from small counts"],
        ["Meeting days are stored with each week","Changing them later doesn't rewrite past weeks"],
        ["Statuses are text with a <code>check</code>, not an enum type","Adding a value is a simple migration that works with any provider"],
        ["Session tokens are stored hashed with sha256","A database leak doesn't reveal sign-in tokens"],
        ["No PostgreSQL extensions","Runs on Supabase, PGlite and any other provider"],
        ["RLS on every table, with no policies","Only the table owner, the server, can read a row"],
    ]) + note("warn", "A pull request with a migration follows an order I don't skip: a backup, then a test restore, then I apply the migration myself, then the merge. Vercel deploys code but never runs migrations."))

    s.append('''<h2 id="s6"><span class="n">3.6</span>The API</h2>
<div class="prose"><p>The API is JSON over HTTPS. Routes are spread across the modules, and each module registers its own in <code>http/routes.ts</code>:</p></div>
''' + table(["Module","Routes","Examples"], [
        ["Identity","7","<code>POST /auth/login</code>, <code>GET /me</code>"],
        ["Access","3","<code>PUT /admin/roles/:code</code>"],
        ["Organization","13","<code>PUT /branches/:id/launch</code>, <code>POST /admin/circles</code>"],
        ["Students","11","<code>POST /students/:id/transfer</code>, <code>POST /admin/roster/:circleId/commit</code>"],
        ["Weekly","7","<code>PUT /weeks</code>, <code>POST /edit-requests/:id/decide</code>"],
        ["Daily","6","<code>PUT /daily/attendance</code>"],
        ["Monthly","6","<code>POST /monthly/approve-sound</code>"],
        ["Notifications","12","<code>GET /notifications</code>, <code>POST /announcements</code>"],
        ["Insights","10","<code>GET /sync/bootstrap</code>, <code>GET /insights</code>"],
        ["Monitoring","2","<code>GET /admin/ops</code>"],
    ]) + '''<div class="prose">
<ul>
  <li><strong>Token authentication:</strong> the app sends the session token in an <code>Authorization: Bearer</code> header; the server stores it hashed, valid for 30 days.</li>
  <li><strong>Permission before data:</strong> every route starts with <code>authorize(user, "week.submit")</code> with the permission it needs, and then filters by the user's scope, before any read or write.</li>
  <li><strong>Errors in Arabic:</strong> every error has a fixed code (<code>FORBIDDEN</code>, <code>CONFLICT</code>, …) and an Arabic message the user can understand, with per-student or per-row details for validation errors.</li>
  <li><strong>No duplicates:</strong> the week and day submit commands carry a key generated on the device. If the same key arrives twice, the server returns the first result and repeats nothing.</li>
  <li><strong>Limits:</strong> an allow-list of origins for CORS, and a request-size limit that fits a 2 MB Excel file.</li>
</ul>
</div>''')

    s.append('''<h2 id="s7"><span class="n">3.7</span>Offline work and sync</h2>
<div class="prose"><p>A supervisor enters the week in a village where the internet can drop for days. So the phone saves everything first and sends when it finds a connection:</p></div>
''' + fig(flow([("sys", "Draft", "Saved on the phone with every change"), ("data", "Queue", "Submitting is one command: the whole week and its key"), ("sys", "Server", "Validates and saves in one transaction"), ("ext", "Result", "Accepted, or rejected with the reason in Arabic")], ["submit", "online", "replies"]).replace('class="flow"', 'class="flow labeled"'), "Figure 3-5", "A sheet's journey from the phone to the server.") + '''<div class="prose">
<ul>
  <li><strong>Drafts aren't sent.</strong> They stay in IndexedDB until the supervisor taps “submit”. Anything in the queue becomes read-only, since it may already have reached the server.</li>
  <li><strong>Sending happens in order,</strong> one command at a time, when the connection returns. The key prevents duplicates if the connection drops after the command arrives but before the reply.</li>
  <li><strong>A rejection isn't lost.</strong> If the week is locked or validation fails, the command stays visible with its reason and isn't resent; the supervisor fixes it and submits again. If the sheet is submitted from two devices, the first wins and the second is told why.</li>
  <li><strong>The queue belongs to its owner.</strong> No command is sent with another user's session on the same device. If the session expires, the app asks for sign-in and leaves the queue untouched.</li>
  <li><strong>Pulling:</strong> the phone downloads only the user's own branches, when the app opens, when the user returns to it, when the connection comes back, every 5 minutes while a screen other than entry is open, and on tapping “updated”.</li>
</ul>
<p>The daily work has a queue of its own for the teacher's attendance and recitation, and each day moves through five stages:</p>
</div>
''' + fig(flow([("ext", "Saved", "On the device only"), ("data", "Queued", "Waiting for a connection"), ("sys", "Sending", "Right now"), ("sys", "Uploaded", "Reached the server")]), "Figure 3-6", "The stages of a teacher's day in the queue. The fifth, “rejected”, sends it back to the teacher to fix."))

    D, H, X = B("done", "Done"), B("part", "Partial"), B("need", "Not started")
    s.append('''<h2 id="s8"><span class="n">3.8</span>Security and privacy</h2>
<div class="prose">
<p>I built security on two ideas: only the server decides who sees what, and data goes only to the people who need it.</p>
<ul>
  <li><strong>Authentication:</strong> the admin creates accounts; there's no self sign-up. Passwords are hashed with Node's built-in scrypt, and the session is a random token stored hashed. Five failed attempts within ten minutes lock sign-in for fifteen minutes, ten in a row lock it for an hour, and each network address has its own limit.</li>
  <li><strong>Revoking sessions:</strong> changing a password or deactivating an account revokes its sessions, and a deactivated account's session is refused.</li>
  <li><strong>Authorization:</strong> permission and scope together on every route, with a test for the allowed case and the forbidden one. An automated check forbids asking for a role by name.</li>
  <li><strong>The database:</strong> the browser never connects to Supabase. Migration 0005 enabled RLS on every table with no policies and revoked the public key's privileges, and a test fails if any table is opened to it.</li>
  <li><strong>Data minimization:</strong> a phone receives only its owner's branches, and the donor report is built from totals by a path that never reads names.</li>
  <li><strong>Excel:</strong> a 2 MB limit, <code>.xlsx</code> only, only templates the system produced, and cells with a formula or an error are rejected.</li>
</ul>
<p>This is the state of the controls required before any real data goes in, as I checked them in the code on 23 December 2026:</p>
</div>
''' + table(["Control","Status","Note"], [
        ["Verifying the database's TLS certificate",X,"The connection is encrypted, but the certificate isn't verified"],
        ["HTTPS enforced",D,"Vercel and GitHub Pages enforce it"],
        ["Limiting sign-in attempts",D,"An alert on lockout waits for monitoring"],
        ["Security headers and CSP",X,"No headers on the server, no CSP in the front end"],
        ["Revoking sessions on password change and deactivation",D,"—"],
        ["Separate database accounts for runtime, migrations and backups",X,"One connection for everything"],
        ["Encrypted daily backup and a successful test restore",X,"Backups are manual, before migrations only"],
        ["Public-access test in CI",D,"—"],
        ["Authorization tests for every role and scope",H,"They run in 11 files, but nothing ensures each new route gets a forbidden test"],
        ["Excel checks and formula injection",H,"Missing a test that <code>=1+1</code> is exported as text, not a formula"],
        ["<code>npm audit</code> and secret scanning",X,"—"],
        ["Incident response plan and owner",H,"The steps are written; no owner is named"],
    ]) + note("risk", "Five controls haven't started, and backups are the most serious: the free plan backs up nothing. So no real data goes into the system until they're done. Details are in the <a href=\"../../03-design/HLD/07-cross-cutting-security.md\">security strategy</a> (Arabic)."))

    s.append('''<h2 id="s9"><span class="n">3.9</span>User experience</h2>
<div class="prose">
<p>The first management screen started from the data available: a card per branch with all its numbers, so the director read eight numbers to learn that one branch was late. What she needs first is the answer to one question: does anything need me right now? So I started designing every role in this order:</p>
</div>
''' + fig(flow([("ext", "Task", "What the user does"), ("sys", "Decision", "What they must decide"), ("data", "Information", "What they need to decide"), ("sys", "Placement", "Where it appears, in what order")]), "Figure 3-7", "From task to screen. Anything that doesn't serve a decision stays off the first screen.") + '''
<h3>Navigation by role</h3>
<div class="prose"><p>Three to five sections in each role's bottom bar, and only two levels: a section, then a page inside it. Sections are named after tasks, not data:</p></div>
''' + table(["Role","Sections, in order","Note"], [
        ["Supervisor","Home · My circles · Students · Reports","“Today” is added for an account scoped to specific circles rather than branches"],
        ["Director","Home · Statistics · Students · Reports","Notifications are a bell in the top bar"],
        ["Admin","Home · Branches · People · Settings","Sets up and uploads the first rosters; has no reports"],
        ["Teacher","Home · Today · My students","Their work is daily, so their screens never mention the week"],
    ]) + '''<h3>Design system</h3>
<div class="prose">
<ul>
  <li><strong>Character:</strong> calm and dignified, taken from the center's identity: paper, brown ink and gold. The eight-pointed star marks only the state of a circle's week: outlined for not submitted, filled for submitted, with a check once its month is approved.</li>
  <li><strong>Type:</strong> Cairo, bundled in the app so it works offline, and readable text never smaller than 16. Digits are Latin and fixed-width so they line up in tables and match Excel.</li>
  <li><strong>Color:</strong> screens use only semantic tokens (<code>--surface</code>, <code>--tone-warn</code>…), so the identity changes in one file. Color never carries meaning alone; it always comes with a word.</li>
  <li><strong>Text:</strong> short labels, chips and icons that show the function, with no explanatory sentences or hints on screen.</li>
  <li><strong>The first rule:</strong> anything not documented in the <a href="../../03-design/ux/design-system.md">design system</a> (Arabic) isn't used, and a new color or component is added to it in the same pull request.</li>
</ul>
</div>''')

    s.append('''<h2 id="s10"><span class="n">3.10</span>Screen designs</h2>
<div class="prose"><p>For every new screen I prepare one image with four numbered layouts, each with its pros, cons and a score. I pick one or combine two, it gets built, and then I screenshot the built screen and review it before approving:</p></div>
''' + fig(f'<a href="../../03-design/screens/roles/options.png"><img class="wide" src="../../03-design/screens/roles/options.png" alt="Four proposed layouts for the roles screen" loading="lazy" width="1780" height="1212"></a>', "Image 3-1", "The four layouts for the “Roles” screen. I chose to combine the first and the fourth.") + table(["Screen","What I chose","Why"], [
        ["Roles","Layouts 1 and 4 combined: a card per role, and a role page of “can / can't”","The same pattern as accounts, so the admin learns nothing new. After building it I cut the text down to chips"],
        ["My account","Layout 1: the identity card","All of the user's details at a glance, in chips, not sentences"],
        ["Account permissions","Layout 3: a switch per permission","Like phone settings, with a gold dot where the account differs from its role"],
        ["Send a notice","Layouts 1 and 4 combined: three steps, with inbox and sent tabs","The recipient count shows before sending, and “who read it” sits where you'd look for it"],
        ["Branch status","Layout 3: every branch in one list","The director sees each branch at its stage with its action beside it"],
        ["System monitoring","Layout 1: a health card, then rows","Answers “is the system healthy?” at a glance. On an unmerged branch"],
    ]) + shots(EN, [
        ("roles/screens/2-role-supervisor.png", "Roles", "The supervisor role page", "The supervisor role page as built"),
        ("account/screens/1-supervisor.png", "My account", "A supervisor's account", "My account page for a supervisor"),
        ("account-permissions/screens/1-as-role.png", "Account permissions", "A switch per permission", "The account permissions sheet"),
        ("announcements/screens/1-compose.png", "Send a notice", "The three steps", "The send-a-notice form"),
        ("ops-monitoring/screens/2-health.png", "System monitoring", "System health", "The system health page"),
    ]) + '''<div class="prose"><p>All data in these images is made up. Every layout and screenshot is in the <a href="../../03-design/screens/">screens folder</a>. The screens themselves are in Arabic.</p></div>''')

    s.append('''<h2 id="s11"><span class="n">3.11</span>Extension points</h2>
<div class="prose"><p>Before starting version 2 I asked myself which changes I already knew were coming. I found four, and each would have meant opening six modules or more. So ADR-0017 gave each one an extension point, turning the change into a new file or a row in a table:</p></div>
''' + table(["Point","Before","Now","Extending means"], [
        ["Permissions","Checking the role's name in every route","<code>authorize(user, \"week.submit\")</code>, where the effective set is the role's permissions, plus what was granted to or revoked from the account","A new permission in <code>access.ts</code>"],
        ["Roles","Three roles fixed in code","A <code>roles</code> table: workspace and data scope per role","A new row, added by the admin on the “Roles” screen"],
        ["Notification channels","Web Push imported inside the notifications module","A <code>NotificationChannel</code> port with two adapters: Web Push working, email ready but off","A new adapter in <code>channels/</code>"],
        ["Position units","Surah and juz hard-coded in table constraints","A registry in <code>units.ts</code> and a <code>position_units</code> table","A new unit in the registry, such as the page"],
    ]) + '''<div class="prose"><p>Each point has a scenario in <code>extension-points.test.ts</code> proving the change happens without opening the business modules, plus fitness checks that stop the old way from coming back. The teacher later arrived as a new role through these same points.</p></div>
''' + note("info", "Still open: the page as a memorization unit needs a table of the mushaf's pages and a choice of edition; the channel-preference screen isn't built although its route exists; and failed deliveries are logged but not retried yet.") + '''
''')

    s.append(pager(EN, 3, "2 · Requirements analysis", "4 · Implementation") + '''
<footer class="foot">
  <span>Sources (Arabic): <a href="../../03-design/ADR/README.md">decision log</a> · <a href="../../03-design/HLD/08-modular-monolith.md">module structure</a> · <a href="../../03-design/HLD/07-cross-cutting-security.md">security strategy</a> · <a href="../../03-design/LLD/02-data-model.md">data model</a> · <a href="../../03-design/ux/ux-research-and-ia.md">information architecture</a></span>
  <span>Boundaries: <code>apps/api/test/boundaries.test.ts</code></span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[3]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[3])]:
    write(out, page(L, 3, fn(), sprite(src)))
