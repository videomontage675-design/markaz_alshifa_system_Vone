# يبني صفحة الفصل الرابع (التنفيذ) بالعربية والإنجليزية.
from site_kit import *

def phases(items):
    """بطاقات المراحل: (العنوان، التاريخ، النص، طلبات الدمج)."""
    out = []
    for t, d, body, prs in items:
        out.append(f'<div class="ph"><h4>{t}<time>{d}</time></h4><p>{body}</p><small>{prs}</small></div>')
    return '<div class="phases">' + "".join(out) + "</div>"

TREE = '''<pre class="tree"><code>markaz_alshifa_system_v2_clean/
├── packages/domain/src/      <span class="c" dir="auto">{c_domain}</span>
├── apps/api/
│   ├── src/main/             <span class="c" dir="auto">{c_main}</span>
│   ├── src/modules/&lt;m&gt;/      <span class="c" dir="auto">{c_mod}</span>
│   │   ├── index.ts
│   │   ├── application/
│   │   ├── infrastructure/
│   │   └── http/routes.ts
│   ├── src/shared/           <span class="c" dir="auto">{c_shared}</span>
│   ├── src/contracts/        <span class="c" dir="auto">{c_contracts}</span>
│   └── test/                 <span class="c" dir="auto">{c_apitest}</span>
├── apps/web/src/
│   ├── pages/                <span class="c" dir="auto">{c_pages}</span>
│   ├── components/           <span class="c" dir="auto">{c_comp}</span>
│   ├── lib/                  <span class="c" dir="auto">{c_lib}</span>
│   └── styles/               <span class="c" dir="auto">{c_styles}</span>
├── db/migrations/            <span class="c" dir="auto">{c_mig}</span>
└── e2e/                      <span class="c" dir="auto">{c_e2e}</span></code></pre>'''

# حجم الشيفرة: عدد الملفات والأسطر (ts وtsx وsql وcss) على هذا الفرع، 25 ديسمبر 2026.
SIZE = [("packages/domain/src", 28, "2,498"), ("apps/api/src", 76, "5,484"), ("apps/api/test", 17, "3,228"),
        ("apps/web/src", 105, "11,944"), ("e2e", 8, "697"), ("db/migrations", 18, "836")]

# ───────────────────────── العربية ─────────────────────────
AR = dict(AR_BASE,
 title="التنفيذ · توثيق نظام متابعة الحلقات",
 toc=["التقنيات وبيئة التطوير","هيكل الشيفرة","المراحل بالترتيب الزمني","تطور قاعدة البيانات","ممارسات التطوير","الديون التقنية والقضايا المعروفة"],
)

def ar_body():
    s = []
    s.append('''<p class="eyebrow">الفصل 4 · من 5 إلى 23 ديسمبر 2026</p>
<h1>التنفيذ</h1>
<p class="lead">في هذا الفصل أروي كيف بنيت النظام طلب دمج بعد طلب: بأي أدوات، وكيف رتبت الشيفرة، وما الذي بنيته في كل مرحلة ولماذا، وكيف نمت قاعدة البيانات. وأختم بما تركته دون حل، حتى يعرفه من يكمل بعدي.</p>
<dl class="facts">
  <div><dt>المدة</dt><dd>19 يوماً، من 5 إلى 23 ديسمبر</dd></div>
  <div><dt>طلبات الدمج</dt><dd>43 طلباً مدموجاً · 105 commits</dd></div>
  <div><dt>قاعدة البيانات</dt><dd>17 ترحيلاً مدموجاً، والـ18 في فرع</dd></div>
</dl>''')

    # 4.1
    s.append('''<h2 id="s1"><span class="n">4.1</span>التقنيات وبيئة التطوير</h2>
<div class="prose"><p>اخترت لغة واحدة للطرفين، TypeScript، حتى تُكتب القاعدة مرة واحدة وتعمل في الجوال والخادم (ADR-0013). وفي كل طبقة أخذت أخف أداة تكفي:</p></div>
''' + table(["الطبقة","الأداة","لماذا هي"], [
        ["اللغة","TypeScript 7","لغة واحدة في الواجهة والخادم وحزمة القواعد"],
        ["المستودع","npm workspaces","ثلاث حزم في مستودع واحد دون أداة إضافية: <code>@alshifa/domain</code> والخادم والواجهة"],
        ["الخادم","Hono 4 على Node","إطار صغير يعمل على أي منصة، فلم يتغير حين انتقلت من Render إلى Vercel"],
        ["الواجهة","React 19 وVite 8، مع vite-plugin-pwa","تطبيق ويب تقدمي يُثبَّت ويعمل دون اتصال"],
        ["التخزين المحلي","IndexedDB عبر idb-keyval","المسودات والطابور وآخر البيانات على الجهاز"],
        ["القاعدة","PostgreSQL عبر pg، وPGlite محلياً","PGlite قاعدة PostgreSQL حقيقية داخل العملية، فلا أحتاج خادم قاعدة على جهازي ولا في الاختبارات"],
        ["Excel","exceljs","قالب الأسبوع والكشوف الأولى، بخانات مقفلة وقوائم"],
        ["الإشعار","web-push","البروتوكول القياسي للمتصفح، دون مزوّد مدفوع"],
        ["الاختبار","Vitest 5 وPlaywright 1.66","اختبارات القواعد والخادم ومنطق الشاشات، ثم الشاشات نفسها لكل دور"],
        ["البناء","tsup للخادم، وVite للواجهة","حزمة واحدة للخادم تُنشر دالة على Vercel"],
    ]) + '''<h3>الأوامر اليومية</h3>
<div class="prose"><p>كلها من داخل <code>markaz_alshifa_system_v2_clean/</code>:</p></div>
''' + table(["الأمر","ما يفعله"], [
        ["<code>npm run dev:api</code>","الخادم على المنفذ 8787، على PGlite محلية إن كان <code>DATABASE_URL</code> فارغاً"],
        ["<code>npm run dev:web</code>","الواجهة على المنفذ 5173"],
        ["<code>npm test</code>","اختبارات Vitest كلها"],
        ["<code>npm run typecheck</code>","فحص الأنواع في الحزم الثلاث واختبارات الشاشات"],
        ["<code>npm run build</code>","بناء الخادم والواجهة"],
        ["<code>npm run e2e</code>","اختبارات الشاشات بـ Playwright"],
        ["<code>npm run db:migrate</code>","تطبيق الترحيلات على القاعدة المضبوطة"],
        ["<code>npm run db:seed</code>","بيانات وهمية للتجربة"],
    ]) + note("warn", "على Windows أشغّل Vitest من PowerShell بمسار يبدأ بـ <code>d:\\</code>. من Git Bash يصير حرف القرص <code>D:</code> كبيراً فتفشل كل الاختبارات. وإن وُجد <code>DATABASE_URL</code> في <code>apps/api/.env</code> اتصل الخادم بتلك القاعدة، وللعمل محلياً أضبط <code>SKIP_ENV_FILE=1</code>."))

    # 4.2
    tree = TREE.format(c_domain="القواعد المشتركة واختباراتها", c_main="المدخل، وربط الوحدات، والإعدادات", c_mod="وحدة لكل مجال، عشر وحدات",
        c_shared="محوّلات القاعدة، والترحيل، وExcel، والأحداث", c_contracts="الأحداث المنشورة بين الوحدات", c_apitest="اختبارات الخادم والحدود",
        c_pages="الشاشات", c_comp="المكونات", c_lib="منطق الشاشات واختباراته، والمزامنة", c_styles="رموز التصميم", c_mig="ترحيلات SQL مرقّمة", c_e2e="اختبارات الشاشات لكل دور")
    s.append('''<h2 id="s2"><span class="n">4.2</span>هيكل الشيفرة</h2>
<div class="prose"><p>الشيفرة كلها في مجلد واحد، <code>markaz_alshifa_system_v2_clean/</code>. أما النسخة الأولى في <code>prototype/</code> فحذفتها في 23 ديسمبر، وبقيت في سجل git:</p></div>
''' + fig(tree, "مخطط 4-1", "شجرة المستودع. داخل كل وحدة الطبقات الثلاث التي في <a href=\"03-design.html#s4\">القسم 3.4</a>.") + '''<div class="prose"><p>والواجهة لا تستورد شيئاً من الخادم ولا الخادم من الواجهة. يلتقيان في حزمة القواعد وحدها، وفي العقود المعرّفة فيها. وهذا حجم كل جزء اليوم:</p></div>
''' + table(["المجلد","الملفات","الأسطر"], [[f"<code>{a}</code>", str(b), c] for a, b, c in SIZE]) + '''<div class="prose"><p>عددت ملفات <code>ts</code> و<code>tsx</code> و<code>sql</code> و<code>css</code> على فرع التوثيق في 25 ديسمبر، وفيه شيفرة المراقبة التي لم تُدمج.</p></div>''')

    # 4.3
    s.append('''<h2 id="s3"><span class="n">4.3</span>المراحل بالترتيب الزمني</h2>
<div class="prose"><p>بنيت النظام في تسع مراحل. كل مرحلة طلب دمج أو أكثر، ولكل طلب فرع خاص به. دخل <code>main</code> منها 41 طلباً، ودُمج اثنان في فرع ميزة قبل ذلك:</p></div>
''' + table(["المرحلة","التاريخ","طلبات الدمج","الترحيلات"], [
        ["1. الأساس","5 ديسمبر","<bdi>#1</bdi>","0001"],
        ["2. الأسبوع والتقارير والنشر","5 ديسمبر","<bdi>#2</bdi>، <bdi>#3</bdi>","0002"],
        ["3. تحسين الواجهات","5 – 9 ديسمبر","<bdi>#4</bdi> إلى <bdi>#15</bdi>","0003 – 0007"],
        ["4. الإصدار الأول","13 – 15 ديسمبر","<bdi>#16</bdi> إلى <bdi>#21</bdi>","0008"],
        ["5. تقسيم الوحدات","15 ديسمبر","<bdi>#22</bdi> إلى <bdi>#30</bdi>","—"],
        ["6. الإصدار الثاني","16 – 17 ديسمبر","<bdi>#31</bdi>","0009 – 0012"],
        ["7. دور المعلم","19 – 20 ديسمبر","<bdi>#32</bdi> إلى <bdi>#35</bdi>","0013 – 0017"],
        ["8. واجهات الأدوار بالتصميم المعتمد","22 – 23 ديسمبر","<bdi>#36</bdi> إلى <bdi>#41</bdi>","—"],
        ["9. تقوية الأمن والمراقبة","23 ديسمبر","<bdi>#42</bdi>، <bdi>#43</bdi>، وفرع المراقبة","0018 في فرع"],
    ]) + phases([
        ("1. الأساس", "5 ديسمبر",
         "بعد قبول قرارات المستوى العالي بدأت مباشرة: نموذج البيانات في الترحيل الأول، وحزمة القواعد R1 إلى R19 برسائلها العربية، وخادم بمسار الدخول، وواجهة فارغة. بدأت قبل اكتمال وثائق التصميم التفصيلي، لأن الشيفرة كانت أسرع طريق للتحقق من النموذج.",
         "<bdi>#1</bdi> الأساس: القرارات، ونموذج البيانات، والقواعد، والخادم، والواجهة"),
        ("2. الأسبوع والتقارير والنشر", "5 ديسمبر",
         "في اليوم نفسه بنيت قلب النظام: إدخال الأسبوع مع العمل دون اتصال، وقالب Excel، والتقرير الشهري المستنبط، والإشعارات، وشاشات الإعداد. ثم نشرت الواجهة على GitHub Pages والخادم على Vercel.",
         "<bdi>#2</bdi> م1–م4: الإدخال الأسبوعي وExcel والتقارير والإشعارات والإعداد · <bdi>#3</bdi> النشر"),
        ("3. تحسين الواجهات", "5 – 9 ديسمبر",
         "راجعت التصميم شاشة شاشة، وجاءت معها قرارات المديرة في 7 ديسمبر: الرفع يقفل الكشف، والتعديل بطلب، والشهري تعتمده هي. وأغلقت الوصول العام إلى القاعدة، وجعلت لكل فرع مشرفاً واحداً. ثم أعدت تصميم الرئيسية لكل دور على مبدأ واحد: شاشة هادئة، بطاقة حالة، ثم أقسام ثابتة. وأضفت أرقام الآيات وبطاقة إدخال أسرع.",
         "<bdi>#4</bdi> و<bdi>#5</bdi> وضوح الواجهة · <bdi>#6</bdi> القفل وطلب التعديل · <bdi>#7</bdi> إغلاق الوصول العام · <bdi>#8</bdi> مشرف واحد ومخططات ERD · <bdi>#9</bdi> إلى <bdi>#12</bdi> رئيسية المشرف وحلقاتي والمديرة والمسؤول · <bdi>#13</bdi> الآيات · <bdi>#14</bdi> الكشف المرفوع والطلاب · <bdi>#15</bdi> مراجعة السورة الواحدة والتحديث التلقائي وتصميم موحد للتقرير"),
        ("4. الإصدار الأول", "13 – 15 ديسمبر",
         "وثّقت الإصدار الأول وكتبت استراتيجية الأمن. ثم ما طلبته التجربة: تقارير لأي فترة بحد يضبطه المسؤول، ونظرة على كل الفروع في رئيسية المديرة، وعتبات تنبيه الحضور في الإعدادات، وبداية كل فرع بقرار المديرة. وأداة لمرة واحدة تمسح بيانات أسابيع فرع التجربة.",
         "<bdi>#16</bdi> توثيق الإصدار الأول واستراتيجية الأمن · <bdi>#17</bdi> فترات التقارير · <bdi>#18</bdi> الفروع بنظرة · <bdi>#19</bdi> عتبات التنبيه · <bdi>#20</bdi> بداية الفرع (R27) · <bdi>#21</bdi> مسح بيانات التجربة"),
        ("5. تقسيم الوحدات", "15 ديسمبر",
         "بعد مراجعة 14 ديسمبر نفذت ADR-0016 في ليلة واحدة بخطوات صغيرة، طلب دمج لكل خطوة: فحوص الحدود أولاً حتى تحرسني، ثم توزيع <code>common.ts</code> و<code>reports.ts</code> و<code>excel.ts</code> على مالكيها، ثم شاشة لكل ملف في الواجهة. وختمت باختبارات Playwright لكل دور، وكشفت أول جولة منها خلل عرض على الجوال: خيار الدور في نافذة «حساب جديد» كان ينطوي إلى خط رفيع.",
         "<bdi>#22</bdi> فحوص الحدود · <bdi>#23</bdi> إلى <bdi>#26</bdi> تقسيم الملفات الكبيرة على مالكيها · <bdi>#27</bdi> و<bdi>#28</bdi> مسؤولية واحدة في الواجهة · <bdi>#29</bdi> و<bdi>#30</bdi> اختبارات الشاشات"),
        ("6. الإصدار الثاني", "16 – 17 ديسمبر",
         "قيّمت جاهزية الهيكل لأربعة تغييرات قادمة، فوجدت خمس نقاط اختناق، أخطرها فحوص الدور المبعثرة في 24 ملفاً. فأعدت الهيكلة في مجلد جديد دون أن أمس الأول، بنقاط التوسع الأربع في ADR-0017، ونجحت فيه الاختبارات الـ325 كلها. ومعه الإشعارات اليدوية، ودليل تشغيل ليوم التحويل.",
         "<bdi>#31</bdi> إعادة الهيكلة في <code>markaz_alshifa_system_v2_clean</code>، والإشعارات اليدوية، ودليل يوم التحويل"),
        ("7. دور المعلم", "19 – 20 ديسمبر",
         "دخل المعلم دوراً يومياً عبر نقاط التوسع نفسها: نطاقه حلقاته، ويسجّل الحضور والتسميع في يومه بطابور مستقل يعمل دون اتصال. ومعه سلّم التقدير الجديد، وعبارة تقدير يومية واسم المستخدم في الشريط لكل الأدوار.",
         "<bdi>#32</bdi> و<bdi>#34</bdi> الحضور اليومي للمعلم · <bdi>#33</bdi> تقرير الطلاب · <bdi>#35</bdi> عبارة التقدير والاسم في الشريط"),
        ("8. واجهات الأدوار بالتصميم المعتمد", "22 – 23 ديسمبر",
         "بنيت هيكلاً مشتركاً للشاشات، شريطاً علوياً ثابتاً ورجوعاً بأيقونة، ثم أعدت واجهات المديرة كلها على التصميم الذي اخترته. وبنيت شاشات المشرف الثلاث عشرة في <bdi>#37</bdi>، وشاشات مسؤول النظام في <bdi>#38</bdi>، ودمجتهما في فرع مشترك بعد جولات مراجعة، ثم دخلا <code>main</code> معاً في <bdi>#39</bdi> مع شاشة الدخول. ثم نظفت المستودع: الإصدار الثاني وحده، وحذف <code>prototype/</code>.",
         "<bdi>#36</bdi> واجهات المديرة والهيكل المشترك · <bdi>#37</bdi> و<bdi>#38</bdi> شاشات المشرف والمسؤول · <bdi>#39</bdi> دمجها في <code>main</code> مع الدخول · <bdi>#40</bdi> الإصدار الثاني وحده · <bdi>#41</bdi> ترقية الفحص الآلي إلى Node 24"),
        ("9. تقوية الأمن والمراقبة", "23 ديسمبر",
         "راجعت استراتيجية الأمن مقابل الشيفرة بنداً بنداً، وبدأت بأقربها خطراً: حد محاولات الدخول، وفرض تغيير الكلمة المؤقتة. ثم بنيت مراقبة النظام لمسؤول النظام، وهي في فرع لم يُدمج لأن فيها ترحيلاً.",
         "<bdi>#42</bdi> حد المحاولات والكلمة المؤقتة · <bdi>#43</bdi> حالة تنفيذ الأمن · فرع <code>feature/ops-monitoring</code>"),
    ]))

    # 4.4
    s.append('''<h2 id="s4"><span class="n">4.4</span>تطور قاعدة البيانات</h2>
<div class="prose"><p>في <a href="03-design.html#s5">القسم 3.5</a> ما أضافه كل ترحيل. وهنا لماذا كتبته، ومتى، وفي أي طلب دمج:</p></div>
''' + table(["الترحيل","التاريخ","الطلب","لماذا"], [
        ["0001","5 ديسمبر","<bdi>#1</bdi>","النواة من نموذج البيانات المعتمد"],
        ["0002","5 ديسمبر","<bdi>#2</bdi>","التقرير الشهري والإشعارات، وجدول الأوامر المعالجة حتى لا يتكرر رفع (ADR-0003)"],
        ["0003","7 ديسمبر","<bdi>#6</bdi>","قرار المديرة: الرفع يقفل الكشف (R16)، والتعديل بطلب (R20)، والشهري تعتمده هي (R21)"],
        ["0004","7 ديسمبر","<bdi>#6</bdi>","أرقام إدارة صحيحة: متى تغيّرت حالة الطالب (R24)، وتذكير المشرف"],
        ["0005","7 ديسمبر","<bdi>#7</bdi>","Supabase يمنح المفتاح العام كل الصلاحيات على كل جدول جديد، وتطبيقي لا يستعمله"],
        ["0006","8 ديسمبر","<bdi>#8</bdi>","قرار 7 ديسمبر: للفرع مشرف واحد، والمشرف قد يتولى أكثر من فرع"],
        ["0007","8 ديسمبر","<bdi>#13</bdi>","المعلمون يكتبون أرقام الآيات في دفاترهم (ADR-0008)"],
        ["0008","15 ديسمبر","<bdi>#20</bdi>","المديرة تحدد بداية كل فرع ومتى يصير تقريره رسمياً (R27)"],
        ["0009","16 ديسمبر","<bdi>#31</bdi>","الأدوار بيانات، والتفويض بالإذن (ADR-0017)"],
        ["0010","16 ديسمبر","<bdi>#31</bdi>","وحدات الموضع سجل لا قيود ثابتة (ADR-0017)"],
        ["0011","16 ديسمبر","<bdi>#31</bdi>","قنوات الإشعار، والبريد جاهز ومعطّل (ADR-0017)"],
        ["0012","17 ديسمبر","<bdi>#31</bdi>","الإشعارات اليدوية من المديرة والمشرفين، مع إثبات القراءة"],
        ["0013","19 ديسمبر","<bdi>#32</bdi>","المعلم دور نطاقه حلقاته لا فروعه"],
        ["0014","19 ديسمبر","<bdi>#32</bdi>","حساب المعلم أول مرة، ومسارات حفظ قابلة للتتبع، ووحدة الصفحة"],
        ["0015","19 ديسمبر","<bdi>#32</bdi>","يتحكم مسؤول النظام في السماح بتغيير كلمة المرور ذاتياً"],
        ["0016","19 ديسمبر","<bdi>#32</bdi>","الحضور والتسميع اليومي، بطابوره وعدم تكراره"],
        ["0017","20 ديسمبر","<bdi>#34</bdi>","سلّم تقدير بأربع درجات، وأنواع التسميع اليومي"],
        ["0018","23 ديسمبر","فرع","أحداث التشغيل منفصلة عن سجل التدقيق: «ما الذي تعطّل» لا «من فعل ماذا»"],
    ]) + '''<div class="prose"><p>لم أعدّل ترحيلاً بعد تطبيقه قط. وكل ترحيل يبدأ بتعليق يذكر سببه والقرار الذي جاء منه، ومعظمها يصرّح بأنه لا يحذف أي سجل.</p></div>''')

    # 4.5
    s.append('''<h2 id="s5"><span class="n">4.5</span>ممارسات التطوير</h2>
<h3>الفروع وطلبات الدمج</h3>
<div class="prose"><p>لا أعمل على <code>main</code> مباشرة. لكل تغيير فرع باسم يدل على نوعه، ثم طلب دمج لا يُدمج إلا بعد نجاح الفحص الآلي:</p></div>
''' + table(["البادئة","لماذا","مثال"], [
        ["<code>feature/</code>","ميزة جديدة","<code>feature/teacher-daily-attendance</code>"],
        ["<code>fix/</code>","إصلاح","<code>fix/auth-hardening</code>"],
        ["<code>chore/</code>","صيانة المستودع والأدوات","<code>chore/actions-node24</code>"],
        ["<code>docs/</code>","توثيق","<code>docs/security-status</code>"],
    ]) + '''<div class="prose"><p>وقبل 19 ديسمبر كانت أسماء الفروع وصفاً مباشراً بلا بادئة، مثل <code>branch-launch</code> و<code>split-excel</code>.</p></div>
''' + fig(flow([("sys", "فرع", "تغيير واحد"), ("sys", "طلب دمج", "وصف بالعربية"), ("data", "الفحص الآلي", "الأنواع، والاختبارات، والبناء، والشاشات"), ("ext", "الدمج", "بإذني فقط")], ["يُفتح", "يشغّل", "ينجح"]).replace('class="flow"', 'class="flow labeled"'), "مخطط 4-2", "طريق التغيير إلى <code>main</code>. وطلب فيه ترحيل يمر قبل الدمج بالنسخ والاسترجاع والترحيل.") + '''
<h3>عناوين الـ commits</h3>
<div class="prose"><p>العنوان «الجزء: ما تغيّر» في حدود 50 حرفاً، والتفاصيل نقاطاً تحته، مثل «الدخول: حد المحاولات وفرض الكلمة المؤقتة». كانت أغلب العناوين في الأيام الأولى بالإنجليزية، ثم ثبّتت هذه الصيغة بالعربية. ولا أعيد كتابة commit رُفع.</p></div>
<h3>قواعد ملزمة</h3>
<div class="prose"><ul>
  <li>المتصفح يتصل بالخادم فقط، ولا يتصل بـ Supabase أبداً.</li>
  <li>كل تغيير في الجداول بترحيل جديد، ولا يُعدَّل ترحيل طُبّق، وكل جدول جديد يفعّل RLS.</li>
  <li>طلب الدمج الذي فيه ترحيل: نسخة احتياطية، ثم تجربة الاسترجاع، ثم الترحيل بموافقتي، ثم الدمج.</li>
  <li>القواعد تُكتب مرة واحدة في <code>packages/domain</code>، ولكل جدول وحدة مالكة واحدة.</li>
  <li>كل مسار جديد يفحص الإذن والنطاق في الخادم، ومعه اختبار للمسموح والممنوع.</li>
  <li>لا أسرار ولا بيانات حقيقية في المستودع. البيانات كلها وهمية.</li>
  <li>لا دفع إلى <code>main</code> ولا دمج دون إذني.</li>
</ul></div>
<h3>عادات في الواجهة</h3>
<div class="prose"><ul>
  <li>قبل بناء أي شاشة جديدة صورة واحدة فيها أربعة أشكال مرقمة، أختار منها (<a href="03-design.html#s10">القسم 3.10</a>).</li>
  <li>بعد البناء لقطة للشاشة المنفذة أراجعها قبل النشر.</li>
  <li>لا مكوّن جديد إن وُجد نمط معتمد يؤدي الغرض، ولا لون أو مكوّن خارج نظام التصميم.</li>
</ul></div>''')

    # 4.6
    s.append('''<h2 id="s6"><span class="n">4.6</span>الديون التقنية والقضايا المعروفة</h2>
<div class="prose"><p>هذا ما أعرف أنه ناقص أو مؤجل. رتبته بأثره على تشغيل النظام ببيانات حقيقية:</p></div>
''' + table(["القضية","أثرها","ما يلزم"], [
        ["خمسة ضوابط أمن لم تبدأ، أولها النسخ الاحتياطي اليومي","لا تدخل بيانات حقيقية قبلها","التفصيل في <a href=\"03-design.html#s8\">القسم 3.8</a>"],
        ["المراقبة في فرع لم يُدمج","مسؤول النظام لا يرى الأعطال ولا سجل التدقيق","نسخ واسترجاع، ثم الترحيل 0018، ثم الدمج"],
        ["قراءة Excel بـ exceljs مباشرة، دون منفذ","المكتبة مصدر ثغرات متوسطة في تبعياتها، واستبدالها يمس عدة وحدات","تنفيذ منفذ القراءة (الخطوة 6 في ADR-0016)"],
        ["السحب يحمّل كل البيانات في كل مرة","استهلاك أكبر للبيانات مع نمو المركز","تحميل ما تغيّر منذ آخر مزامنة فقط"],
        ["حزمة الواجهة فوق 500 كيلوبايت بعد التصغير","تحميل أول أبطأ على جوال ضعيف","تقسيم الحزمة بحسب الدور"],
        ["الشهري يُبنى من الكشوف الأسبوعية لا من السجل اليومي","ما يسجّله المعلم يومياً لا يصل إلى تقرير الشهر","قرار في علاقة اليومي بالأسبوعي"],
        ["خطة المعلم من المرحلة 7 إلى 12 لم تُنفذ","لا تعديل لسجل قديم، ولا تقويم للحلقة، ولا طلبات طلابية","عشرة قرارات تنتظرني في <a href=\"../04-implementation/03-teacher-role-handoff.md\">حزمة التسليم</a>"],
        ["شاشة تفضيل القنوات غير مبنية، وما فشل تسليمه لا يُعاد","المستخدم لا يختار قنواته، والإشعار الفاشل يبقى فاشلاً","شاشة فوق المسار الموجود، ومهمة إعادة إرسال"],
        ["الصفحة وحدةً للحفظ بلا بيانات","لا يمكن تسجيل الحفظ بالصفحة بعد","جدول صفحات المصحف، واختيار طبعته"],
        ["ما لم يُقس في الميدان","التخزين الدائم وWeb Push على جوالات المشرفين، وأداء Excel على Vercel","قياسها في تجربة فرع عناقب"],
        ["لا فحص يضمن اختبار الممنوع لكل مسار جديد","مسار جديد قد يُدمج دون اختبار 403","فحص لياقة يقارن المسارات بالاختبارات"],
    ]) + note("info", "ما في هذا الجدول ليس أخطاء مخفية، بل قرارات تأجيل أعرفها. وكل بند منها مسجّل في مصدره: استراتيجية الأمن، أو ADR-0016، أو تقرير إعادة الهيكلة، أو حزمة تسليم دور المعلم."))

    s.append(pager(AR, 4, "3 · التصميم المعماري", "5 · الاختبار والجودة") + '''
<footer class="foot">
  <span>المصادر: <a href="../04-implementation/01-readiness-assessment.md">تقييم الجاهزية</a> · <a href="../04-implementation/02-restructure-report.md">تقرير إعادة الهيكلة</a> · <a href="../04-implementation/03-teacher-role-handoff.md">حزمة تسليم دور المعلم</a> · سجل git</span>
  <span>الترحيلات: <code>db/migrations/</code></span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="Implementation · Halaqat Tracker Documentation",
 toc=["Technologies and development setup","Code structure","Stages in order","How the database grew","Development practices","Technical debt and known issues"],
)

def en_body():
    s = []
    s.append('''<p class="eyebrow">Chapter 4 · 5 to 23 December 2026</p>
<h1>Implementation</h1>
<p class="lead">This chapter tells how I built the system one pull request at a time: with which tools, how I organized the code, what I built at each stage and why, and how the database grew. It ends with what I've left unsolved, so whoever continues after me knows about it.</p>
<dl class="facts">
  <div><dt>Duration</dt><dd>19 days, 5 to 23 December</dd></div>
  <div><dt>Pull requests</dt><dd>43 merged · 105 commits</dd></div>
  <div><dt>Database</dt><dd>17 migrations merged, the 18th on a branch</dd></div>
</dl>''')

    s.append('''<h2 id="s1"><span class="n">4.1</span>Technologies and development setup</h2>
<div class="prose"><p>I chose one language for both sides, TypeScript, so a rule is written once and runs on the phone and the server (ADR-0013). For each layer I took the lightest tool that does the job:</p></div>
''' + table(["Layer","Tool","Why this one"], [
        ["Language","TypeScript 7","One language for the front end, the server and the rules package"],
        ["Repository","npm workspaces","Three packages in one repository with no extra tooling: <code>@alshifa/domain</code>, the server and the front end"],
        ["Server","Hono 4 on Node","A small framework that runs anywhere, so nothing changed when I moved from Render to Vercel"],
        ["Front end","React 19 and Vite 8, with vite-plugin-pwa","A progressive web app that installs and works offline"],
        ["Local storage","IndexedDB via idb-keyval","Drafts, the queue and the latest data on the device"],
        ["Database","PostgreSQL via pg, PGlite locally","PGlite is real PostgreSQL inside the process, so I need no database server on my machine or in tests"],
        ["Excel","exceljs","The week template and the first rosters, with locked cells and drop-downs"],
        ["Push","web-push","The browser's standard protocol, no paid provider"],
        ["Testing","Vitest 5 and Playwright 1.66","Tests for rules, the server and screen logic, then the screens themselves for every role"],
        ["Build","tsup for the server, Vite for the front end","One server bundle, deployed as a function on Vercel"],
    ]) + '''<h3>Everyday commands</h3>
<div class="prose"><p>All run from inside <code>markaz_alshifa_system_v2_clean/</code>:</p></div>
''' + table(["Command","What it does"], [
        ["<code>npm run dev:api</code>","The server on port 8787, on a local PGlite if <code>DATABASE_URL</code> is empty"],
        ["<code>npm run dev:web</code>","The front end on port 5173"],
        ["<code>npm test</code>","The whole Vitest suite"],
        ["<code>npm run typecheck</code>","Type checks for the three packages and the screen tests"],
        ["<code>npm run build</code>","Builds the server and the front end"],
        ["<code>npm run e2e</code>","Screen tests with Playwright"],
        ["<code>npm run db:migrate</code>","Applies migrations to the configured database"],
        ["<code>npm run db:seed</code>","Made-up data for trying things out"],
    ]) + note("warn", "On Windows I run Vitest from PowerShell with a path starting <code>d:\\</code>. From Git Bash the drive letter becomes an uppercase <code>D:</code> and every suite fails. If <code>apps/api/.env</code> has a <code>DATABASE_URL</code>, the server connects to that database; to work locally I set <code>SKIP_ENV_FILE=1</code>."))

    tree = TREE.format(c_domain="Shared rules and their tests", c_main="Entry point, module wiring, configuration", c_mod="One module per domain, ten in all",
        c_shared="Database adapters, migrations, Excel, events", c_contracts="Events published between modules", c_apitest="Server and boundary tests",
        c_pages="Screens", c_comp="Components", c_lib="Screen logic and its tests, sync", c_styles="Design tokens", c_mig="Numbered SQL migrations", c_e2e="Screen tests per role")
    s.append('''<h2 id="s2"><span class="n">4.2</span>Code structure</h2>
<div class="prose"><p>All the code lives in one folder, <code>markaz_alshifa_system_v2_clean/</code>. I deleted the first version in <code>prototype/</code> on 23 December; it remains in git history:</p></div>
''' + fig(tree, "Figure 4-1", "The repository tree. Each module holds the three layers described in <a href=\"03-design.html#s4\">section 3.4</a>.") + '''<div class="prose"><p>The front end imports nothing from the server and the server nothing from the front end. They meet only in the rules package and the contracts defined there. This is the size of each part today:</p></div>
''' + table(["Folder","Files","Lines"], [[f"<code>{a}</code>", str(b), c] for a, b, c in SIZE]) + '''<div class="prose"><p>I counted <code>ts</code>, <code>tsx</code>, <code>sql</code> and <code>css</code> files on the docs branch on 25 December, which includes the unmerged monitoring code.</p></div>''')

    s.append('''<h2 id="s3"><span class="n">4.3</span>Stages in order</h2>
<div class="prose"><p>I built the system in nine stages. Each stage is one or more pull requests, and each pull request has its own branch. Forty-one of them went into <code>main</code>; two were merged into a feature branch first:</p></div>
''' + table(["Stage","Dates","Pull requests","Migrations"], [
        ["1. Foundation","5 December","#1","0001"],
        ["2. The week, reports and deployment","5 December","#2, #3","0002"],
        ["3. Interface improvements","5 – 9 December","#4 to #15","0003 – 0007"],
        ["4. Version 1","13 – 15 December","#16 to #21","0008"],
        ["5. Splitting the modules","15 December","#22 to #30","—"],
        ["6. Version 2","16 – 17 December","#31","0009 – 0012"],
        ["7. The teacher role","19 – 20 December","#32 to #35","0013 – 0017"],
        ["8. Role screens in the approved design","22 – 23 December","#36 to #41","—"],
        ["9. Security hardening and monitoring","23 December","#42, #43, and the monitoring branch","0018 on a branch"],
    ]) + phases([
        ("1. Foundation", "5 December",
         "Once the high-level decisions were accepted I started straight away: the data model in the first migration, the rules package R1 to R19 with its Arabic messages, a server with a sign-in route, and an empty front end. I started before the detailed-design documents were finished, because code was the fastest way to test the model.",
         "#1 Foundation: decisions, data model, rules, server and front end"),
        ("2. The week, reports and deployment", "5 December",
         "The same day I built the heart of the system: week entry with offline work, the Excel template, the derived monthly report, notifications and the setup screens. Then I deployed the front end to GitHub Pages and the server to Vercel.",
         "#2 M1–M4: weekly entry, Excel, reports, notifications and setup · #3 Deployment"),
        ("3. Interface improvements", "5 – 9 December",
         "I reviewed the design screen by screen, and the director's decisions of 7 December came with it: submitting locks the sheet, edits go through a request, and she approves the monthly report herself. I closed public access to the database and gave each branch a single supervisor. Then I redesigned each role's home on one principle: a calm screen, one status card, then fixed sections. I added verse numbers and a faster entry card.",
         "#4 and #5 Interface clarity · #6 Locking and edit requests · #7 Closing public access · #8 One supervisor and ERDs · #9 to #12 Home screens for supervisor, circles, director and admin · #13 Verses · #14 Submitted sheet and students · #15 Single-surah review, automatic updates, one report design"),
        ("4. Version 1", "13 – 15 December",
         "I documented version 1 and wrote the security strategy. Then what the pilot asked for: reports for any period with a limit set by the admin, every branch at a glance on the director's home, attendance alert thresholds in settings, and each branch's start set by the director. Plus a one-time tool to wipe the pilot branch's weekly data.",
         "#16 Version 1 documentation and security strategy · #17 Report periods · #18 Branches at a glance · #19 Alert thresholds · #20 Branch start (R27) · #21 Pilot data wipe"),
        ("5. Splitting the modules", "15 December",
         "After the 14 December review I carried out ADR-0016 in one night, in small steps with a pull request each: the boundary checks first so they would guard me, then spreading <code>common.ts</code>, <code>reports.ts</code> and <code>excel.ts</code> across their owners, then one screen per file in the front end. I finished with Playwright tests for every role; their first run exposed a display bug on phones: the role choice in the “new account” sheet collapsed to a thin line.",
         "#22 Boundary checks · #23 to #26 Splitting the large files across their owners · #27 and #28 Single responsibility in the front end · #29 and #30 Screen tests"),
        ("6. Version 2", "16 – 17 December",
         "I assessed how ready the structure was for four upcoming changes and found five bottlenecks, the worst being role checks scattered across 24 files. So I restructured into a new folder without touching the old one, with the four extension points from ADR-0017, and all 325 tests passed there. Manual notices came with it, along with a runbook for switch-over day.",
         "#31 Restructuring into <code>markaz_alshifa_system_v2_clean</code>, manual notices, switch-day runbook"),
        ("7. The teacher role", "19 – 20 December",
         "The teacher arrived as a daily role through those same extension points: scoped to their circles, recording attendance and recitation for the day in a separate queue that works offline. With it came the new grade scale, a daily encouraging phrase, and the user's name in the top bar for every role.",
         "#32 and #34 Teacher daily attendance · #33 Student report · #35 Daily phrase and name in the bar"),
        ("8. Role screens in the approved design", "22 – 23 December",
         "I built a shared shell for the screens, a fixed top bar and an icon back button, then rebuilt all of the director's screens in the design I had chosen. Next came the supervisor's thirteen screens in #37 and the admin screens in #38. After rounds of review I merged both into a shared branch, and they reached <code>main</code> together in #39 along with the sign-in screen. Then I cleaned up the repository: version 2 only, and <code>prototype/</code> deleted.",
         "#36 Director screens and shared shell · #37 and #38 Supervisor and admin screens · #39 Bringing them into <code>main</code> with sign-in · #40 Version 2 only · #41 CI upgraded to Node 24"),
        ("9. Security hardening and monitoring", "23 December",
         "I checked the security strategy against the code item by item and started with the most pressing: limiting sign-in attempts and forcing a change of temporary passwords. Then I built system monitoring for the admin; it's on an unmerged branch because it contains a migration.",
         "#42 Attempt limits and temporary passwords · #43 Security implementation status · branch <code>feature/ops-monitoring</code>"),
    ]))

    s.append('''<h2 id="s4"><span class="n">4.4</span>How the database grew</h2>
<div class="prose"><p><a href="03-design.html#s5">Section 3.5</a> lists what each migration added. Here is why I wrote it, when, and in which pull request:</p></div>
''' + table(["Migration","Date","PR","Why"], [
        ["0001","5 December","#1","The core, from the approved data model"],
        ["0002","5 December","#2","The monthly report and notifications, plus a processed-commands table so a submission is never applied twice (ADR-0003)"],
        ["0003","7 December","#6","The director's decision: submitting locks the sheet (R16), edits go through a request (R20), and she approves the monthly report (R21)"],
        ["0004","7 December","#6","Correct management numbers: when a student's status changed (R24), and supervisor reminders"],
        ["0005","7 December","#7","Supabase grants the public key full privileges on every new table, and my app never uses it"],
        ["0006","8 December","#8","The 7 December decision: one supervisor per branch, and a supervisor may cover several branches"],
        ["0007","8 December","#13","Teachers write verse numbers in their notebooks (ADR-0008)"],
        ["0008","15 December","#20","The director sets each branch's start and when its report becomes official (R27)"],
        ["0009","16 December","#31","Roles as data, authorization by permission (ADR-0017)"],
        ["0010","16 December","#31","Position units as a registry, not hard-coded constraints (ADR-0017)"],
        ["0011","16 December","#31","Notification channels, with email ready but off (ADR-0017)"],
        ["0012","17 December","#31","Manual notices from the director and supervisors, with read receipts"],
        ["0013","19 December","#32","The teacher as a role scoped to circles rather than branches"],
        ["0014","19 December","#32","First-time teacher accounts, traceable memorization paths, the page unit"],
        ["0015","19 December","#32","The admin controls whether users may change their own passwords"],
        ["0016","19 December","#32","Daily attendance and recitation, with their own queue and de-duplication"],
        ["0017","20 December","#34","A four-level grade scale, and daily recitation types"],
        ["0018","23 December","Branch","Operational events kept apart from the audit log: “what broke”, not “who did what”"],
    ]) + '''<div class="prose"><p>I have never edited a migration after applying it. Every migration opens with a comment giving its reason and the decision behind it, and most state that they delete no records.</p></div>''')

    s.append('''<h2 id="s5"><span class="n">4.5</span>Development practices</h2>
<h3>Branches and pull requests</h3>
<div class="prose"><p>I never work on <code>main</code> directly. Every change gets a branch named after its kind, then a pull request that's only merged once the automated checks pass:</p></div>
''' + table(["Prefix","For","Example"], [
        ["<code>feature/</code>","A new feature","<code>feature/teacher-daily-attendance</code>"],
        ["<code>fix/</code>","A fix","<code>fix/auth-hardening</code>"],
        ["<code>chore/</code>","Repository and tooling upkeep","<code>chore/actions-node24</code>"],
        ["<code>docs/</code>","Documentation","<code>docs/security-status</code>"],
    ]) + '''<div class="prose"><p>Before 19 December branch names were plain descriptions with no prefix, such as <code>branch-launch</code> and <code>split-excel</code>.</p></div>
''' + fig(flow([("sys", "Branch", "One change"), ("sys", "Pull request", "Described in Arabic"), ("data", "Automated checks", "Types, tests, build, screens"), ("ext", "Merge", "Only with my approval")], ["opens", "runs", "passes"]).replace('class="flow"', 'class="flow labeled"'), "Figure 4-2", "The path of a change into <code>main</code>. A pull request with a migration also goes through backup, restore and migration before the merge.") + '''
<h3>Commit titles</h3>
<div class="prose"><p>The title follows “part: what changed” in about 50 characters, with details as bullets below, for example «الدخول: حد المحاولات وفرض الكلمة المؤقتة» (“Sign-in: attempt limits and forced temporary password”). Most titles in the early days were in English; later I settled on this format in Arabic. I never rewrite a pushed commit.</p></div>
<h3>Binding rules</h3>
<div class="prose"><ul>
  <li>The browser talks only to the server, never to Supabase.</li>
  <li>Every table change is a new migration, an applied migration is never edited, and every new table enables RLS.</li>
  <li>A pull request with a migration: backup, test restore, migration with my approval, then merge.</li>
  <li>Rules are written once in <code>packages/domain</code>, and every table has exactly one owning module.</li>
  <li>Every new route checks permission and scope on the server, with a test for the allowed and the forbidden case.</li>
  <li>No secrets and no real data in the repository. All data is made up.</li>
  <li>No pushing to <code>main</code> and no merging without my approval.</li>
</ul></div>
<h3>Habits in the interface</h3>
<div class="prose"><ul>
  <li>Before building any new screen, one image with four numbered layouts that I choose from (<a href="03-design.html#s10">section 3.10</a>).</li>
  <li>After building, a screenshot of the built screen that I review before publishing.</li>
  <li>No new component if an approved pattern does the job, and no color or component outside the design system.</li>
</ul></div>''')

    s.append('''<h2 id="s6"><span class="n">4.6</span>Technical debt and known issues</h2>
<div class="prose"><p>This is what I know is missing or deferred, ordered by its effect on running the system with real data:</p></div>
''' + table(["Issue","Effect","What it needs"], [
        ["Five security controls not started, daily backups first among them","No real data can go in before them","Details in <a href=\"03-design.html#s8\">section 3.8</a>"],
        ["Monitoring sits on an unmerged branch","The admin can't see failures or the audit log","Backup and restore, then migration 0018, then the merge"],
        ["Excel is read with exceljs directly, with no port","The library brings moderate vulnerabilities through its dependencies, and replacing it touches several modules","Build the read port (step 6 of ADR-0016)"],
        ["Every pull downloads all the data","More data usage as the center grows","Download only what changed since the last sync"],
        ["The front-end bundle is over 500 KB minified","A slower first load on a weak phone","Split the bundle by role"],
        ["The monthly report is built from weekly sheets, not daily records","What a teacher records each day doesn't reach the monthly report","A decision on how daily and weekly relate"],
        ["Stages 7 to 12 of the teacher plan aren't built","No editing of old records, no circle calendar, no student requests","Ten decisions waiting for me in the <a href=\"../../04-implementation/03-teacher-role-handoff.md\">handoff package</a> (Arabic)"],
        ["No channel-preference screen, and failed deliveries aren't retried","Users can't choose their channels, and a failed notice stays failed","A screen on top of the existing route, and a retry job"],
        ["The page as a memorization unit has no data","Memorization can't be recorded by page yet","A table of the mushaf's pages and a choice of edition"],
        ["What hasn't been measured in the field","Persistent storage and Web Push on supervisors' phones, Excel performance on Vercel","Measure them in the pilot at the Anaqib branch"],
        ["Nothing ensures every new route gets a forbidden test","A new route could be merged without a 403 test","A fitness check that matches routes to tests"],
    ]) + note("info", "Nothing in this table is a hidden bug. These are deferrals I know about, and each is recorded at its source: the security strategy, ADR-0016, the restructuring report or the teacher-role handoff package."))

    s.append(pager(EN, 4, "3 · System design", "5 · Testing and quality") + '''
<footer class="foot">
  <span>Sources (Arabic): <a href="../../04-implementation/01-readiness-assessment.md">readiness assessment</a> · <a href="../../04-implementation/02-restructure-report.md">restructuring report</a> · <a href="../../04-implementation/03-teacher-role-handoff.md">teacher-role handoff</a> · git history</span>
  <span>Migrations: <code>db/migrations/</code></span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[4]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[4])]:
    write(out, page(L, 4, fn(), sprite(src)))
