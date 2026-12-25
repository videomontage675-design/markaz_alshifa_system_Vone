# يبني صفحة الفصل السادس (النشر والتشغيل) بالعربية والإنجليزية.
# المصادر: vercel.json، وapps/api/scripts/build-vercel.mjs، و.github/workflows/pages.yml، و.env.example،
# وapps/api/src/main/config.ts، وHLD/07 (§11 إلى §13 و§16)، وdocs/06-operations/database-switch.
from site_kit import *

def job(title, nodes, labels=None):
    f = flow(nodes, labels)
    if labels: f = f.replace('class="flow"', 'class="flow labeled"')
    return f'<div class="tier"><h4>{title}</h4>{f}</div>'

def shots(L, items):
    pre = L["pre"] + "../03-design/screens/"
    return '<div class="shots">' + "".join(
        f'<figure><a href="{pre}{src}"><img src="{pre}{src}" alt="{alt}" loading="lazy" width="400" height="860"></a><figcaption><b>{t}</b>{cap}</figcaption></figure>'
        for src, t, cap, alt in items) + "</div>"

# ───────────────────────── العربية ─────────────────────────
AR = dict(AR_BASE,
 title="النشر والتشغيل · توثيق نظام متابعة الحلقات",
 toc=["البيئات","النشر","الإعداد ومتغيرات البيئة","الترحيل قبل الدمج","المراقبة وسجل التدقيق","الاستجابة للحوادث","إطلاق الفروع","دليل التبديل إلى الإصدار الثاني"],
)

def ar_body():
    s = []
    s.append('''<p class="eyebrow">الفصل 6 · حالة 25 ديسمبر 2026</p>
<h1>النشر والتشغيل</h1>
<p class="lead">أكتب في هذا الفصل أين يعمل النظام، وكيف يصل التغيير من جهازي إلى الناس، وكيف أرحّل القاعدة دون أن أكسر النسخة المنشورة، وكيف أعرف أن النظام سليم، وكيف يدخل كل فرع إليه. وأفرّق في كل قسم بين ما يعمل اليوم وما بقي قبل البيانات الحقيقية.</p>
<dl class="facts">
  <div><dt>الاستضافة</dt><dd>GitHub Pages · Vercel · Supabase</dd></div>
  <div><dt>البيانات</dt><dd>وهمية حتى الآن</dd></div>
  <div><dt>النسخ الاحتياطي</dt><dd>يدوي قبل كل ترحيل، ولا نسخ يومي بعد</dd></div>
</dl>''')

    # 6.1
    s.append('''<h2 id="s1"><span class="n">6.1</span>البيئات</h2>
<div class="prose"><p>للنظام ثلاث بيئات، والفرق بينها في القاعدة وحدها. الشيفرة واحدة، وما يختار القاعدة متغير واحد هو <code>DATABASE_URL</code>:</p></div>
''' + table(["البيئة","القاعدة","كيف تبدأ","لماذا"], [
        ["المحلية","PGlite في <code>.data/pglite</code>","<code>npm run dev:api</code> على 8787، و<code>npm run dev:web</code> على 5173","التطوير اليومي دون حساب ولا شبكة"],
        ["الاختبار","PGlite في الذاكرة لكل ملف، وفي <code>e2e/.data</code> لاختبارات الشاشات","<code>npm test</code> و<code>npm run e2e</code>، والثاني على 8792 و5198","قاعدة جديدة في كل تشغيل، لا تمس غيرها"],
        ["الإنتاج","PostgreSQL على Supabase، في أيرلندا","ينشر وحده بعد الدمج في <code>main</code>","ما يفتحه المستخدمون"],
    ]) + '''<div class="prose"><p>وليس عندي بيئة تجريبية منفصلة على الإنترنت. يقوم مقامها نسخ القاعدة المنشورة واسترجاعها في PGlite على جهازي قبل كل ترحيل (<a href="#s4">القسم 6.4</a>).</p>
<p>ووضعت حاجزاً واحداً بين البيئات: إن لم يجد الخادم <code>DATABASE_URL</code> على Vercel توقف ولم يبدأ. فالقرص هناك مؤقت، وقاعدة محلية عليه تضيع بياناتها مع أول تشغيل جديد للدالة.</p></div>''')

    # 6.2
    s.append('''<h2 id="s2"><span class="n">6.2</span>النشر</h2>
<div class="prose"><p>ثلاث منصات على خطط مجانية، لكل واحدة دور واحد. المتصفح يكلّم الخادم وحده، ولا يعرف عنوان القاعدة:</p></div>
''' + fig('<div class="tiers" style="gap:12px">' +
        job("كل طلب من المستخدم", [("sys", "جوال المستخدم", "تطبيق PWA"), ("sys", "خادم Vercel", "دالة واحدة · Node 22 · دبلن"), ("data", "Supabase", "PostgreSQL · أيرلندا")], ["HTTPS", "SQL"]) +
        job("كل دمج في <code>main</code>", [("ext", "<code>main</code>", "على GitHub"), ("sys", "عمل النشر", "يبني الواجهة"), ("sys", "GitHub Pages", "ملفات ثابتة")], ["", ""]) +
        job("وفي الوقت نفسه", [("ext", "<code>main</code>", "على GitHub"), ("sys", "Vercel", "يبني الخادم"), ("sys", "الدالة الجديدة", "تحل محل القديمة")], ["", ""]) +
        '</div>', "مخطط 6-1", "أين يعمل كل جزء، وكيف يصل إليه التغيير. والخادم يصل إلى القاعدة على المنفذ 6543. الترحيلات ليست في أي من الطريقين: أطبقها أنا قبل الدمج.") + '''
<div class="prose"><ul>
  <li><strong>الواجهة على GitHub Pages.</strong> يبنيها عمل <code>pages.yml</code> حين يتغير شيء في الواجهة أو الحزم، ويأخذ عنوان الخادم من متغير المستودع <code>API_URL</code>. هذا العنوان ليس سراً، فكل متصفح يراه. وإن لم يُضبط المتغير توقف البناء برسالة.</li>
  <li><strong>الخادم على Vercel.</strong> يبنيه <code>vercel.json</code> في جذر المستودع بصيغة Build Output API، دالةً واحدة مجمّعة تستقبل كل الطلبات، مدتها القصوى 30 ثانية، في منطقة دبلن بجوار القاعدة. وما بعد الرد، كتنبيه الجوال، يُكمَل بـ <code>waitUntil</code> لأن الدالة تتوقف بعد الرد.</li>
  <li><strong>القاعدة على Supabase.</strong> الخادم يتصل عبر Transaction pooler على المنفذ 6543، لأن المنفذ 5432 لم يستجب من شبكة المركز في 5 ديسمبر. والمفتاح العام مغلق على كل الجداول (<a href="05-testing.html#s4">القسم 5.4</a>).</li>
</ul>
<p>بدأ الخادم على Render، ثم نقلته إلى Vercel في 5 ديسمبر، ولم يتغير في الشيفرة إلا مدخل صغير، لأن Hono يعمل على أي منصة (ADR-0015).</p></div>''')

    # 6.3
    s.append('''<h2 id="s3"><span class="n">6.3</span>الإعداد ومتغيرات البيئة</h2>
<div class="prose"><p>كل إعداد يأتي من متغيرات البيئة، ولا قيمة سرية في الشيفرة. والقائمة الكاملة موثقة في <code>.env.example</code>:</p></div>
''' + table(["المتغير","أين يُضبط","ما يفعله","سر؟"], [
        ["<code>DATABASE_URL</code>","Vercel، وجهازي عند الترحيل","رابط القاعدة. فارغاً يعني PGlite محلية","نعم"],
        ["<code>ALLOWED_ORIGINS</code>","Vercel","أصول الواجهة المسموح لها بمخاطبة الخادم","لا"],
        ["<code>VAPID_PUBLIC_KEY</code> و<code>VAPID_PRIVATE_KEY</code> و<code>VAPID_SUBJECT</code>","Vercel","تنبيهات الجوال. فارغة تعني الصندوق الداخلي وحده","الخاص نعم"],
        ["<code>APP_URL</code>","Vercel","عنوان الواجهة لروابط قناة البريد، والقناة مطفأة","لا"],
        ["<code>SEED_PASSWORD</code>","جهازي، عند بذر قاعدة خارجية فقط","كلمة مرور الحسابات الوهمية، 10 أحرف على الأقل","نعم"],
        ["<code>PORT</code> و<code>LOCAL_DATA_DIR</code>","جهازي واختبارات الشاشات","منفذ الخادم ومجلد PGlite","لا"],
        ["<code>SKIP_ENV_FILE</code>","جهازي","1 يعني تجاهل <code>apps/api/.env</code>","لا"],
        ["<code>VITE_API_URL</code> و<code>VITE_BASE</code>","بناء الواجهة","عنوان الخادم، ومسار النشر على Pages","لا"],
    ]) + note("warn", "إن كان في <code>apps/api/.env</code> على جهازي رابط القاعدة المنشورة، اتصل بها الخادم المحلي والبذر. لهذا أعمل محلياً بـ <code>SKIP_ENV_FILE=1</code>، وأضع الرابط عند الترحيل في جلسة PowerShell وحدها، فيُمسح بإغلاقها. والملف <code>.env</code> لا يُرفع إلى المستودع أبداً."))

    # 6.4
    s.append('''<h2 id="s4"><span class="n">6.4</span>الترحيل قبل الدمج</h2>
<div class="prose"><p>Vercel ينشر <code>main</code> فور الدمج، ولا يرحّل القاعدة. فإن دمجت طلباً فيه ترحيل قبل تطبيقه، عمل الخادم الجديد على قاعدة قديمة. وهذا ما حدث لي في 15 ديسمبر: دمجت طلب الدمج 20، وفيه الترحيل 0008، دون أن أرحّل، فظل الخادم المنشور نحو ساعة يسأل عن عمود غير موجود، حتى طبقت الترحيل. ومنذ ذلك اليوم ثبّتت هذا الترتيب:</p></div>
''' + fig(flow([("sys", "نسخة احتياطية", "قراءة فقط"), ("data", "تجربة الاسترجاع", "في PGlite، مع الترحيل الجديد"), ("sys", "الترحيل", "بموافقتي، من جهازي"), ("ext", "الدمج", "فينشر Vercel وPages")], ["ثم", "ثم", "ثم"]).replace('class="flow"', 'class="flow labeled"'),
        "مخطط 6-2", "طريق كل طلب دمج فيه ترحيل. لا يُتخطى منه شيء.") + '''
<div class="prose"><ol>
  <li><strong>النسخة الاحتياطية:</strong> لا يوجد <code>pg_dump</code> على جهازي، فأنسخ بسكربت Node عبر <code>pg</code> داخل معاملة للقراءة فقط بعزل <code>repeatable read</code>، فتخرج الجداول كلها من لحظة واحدة. كل جدول يُحفظ JSON ومعه بصمة md5.</li>
  <li><strong>تجربة الاسترجاع:</strong> أسترجع النسخة في PGlite بعد تعطيل المحفزات (<code>session_replication_role = replica</code>)، ثم أطبق الترحيل الجديد عليها وأتحقق من النتيجة. أول تجربة في 15 ديسمبر استرجعت 13 ميغابايت في 3 ثوانٍ.</li>
  <li><strong>الترحيل:</strong> بعد موافقتي أشغّل <code>npm run db:migrate</code> من جهازي على القاعدة المنشورة. كل ترحيل يُطبق كاملاً أو لا يُطبق، ويُسجَّل في <code>schema_migrations</code> فلا يُطبق مرتين.</li>
  <li><strong>الدمج:</strong> بعده مباشرة، فينشر Vercel خادماً يجد القاعدة جاهزة له.</li>
</ol></div>
''' + note("risk", "النسخ اليوم يدوي، قبل الترحيلات فقط. ولا نسخ يومي آلي مشفر خارج Supabase، ولا حساب منفصل للترحيل والنسخ عن حساب التشغيل. وسكربت النسخ نفسه ليس في المستودع بعد. هذه من ضوابط الأمن التي لم تبدأ (<a href=\"03-design.html#s8\">القسم 3.8</a>)، ولا تدخل بيانات حقيقية قبلها."))

    # 6.5
    s.append('''<h2 id="s5"><span class="n">6.5</span>المراقبة وسجل التدقيق</h2>
<div class="prose"><p>أردت أن يجيب مسؤول النظام عن سؤال واحد بنظرة: هل النظام سليم؟ فبنيت المرحلة الأولى من المراقبة في طلب الدمج 44:</p>
<ul>
  <li><strong>فحص الصحة:</strong> <code>GET /health</code> يسأل القاعدة <code>select 1</code>، فيفشل إن انقطعت القاعدة لا الخادم وحده.</li>
  <li><strong>أحداث التشغيل:</strong> جدول <code>ops_events</code> (الترحيل 0018) يسجل أعطال الخادم بالمسار والمستخدم والرسالة الداخلية، وطلبات الكتابة المرفوضة بالحلقة والأسبوع وسبب الرفض. ولا يحفظ محتوى الكشف ولا بيانات الطلاب. يبقى 90 يوماً، ويُحذف الأقدم مع كل إضافة.</li>
  <li><strong>موضع واحد للتسجيل:</strong> معالج الأخطاء في <code>app.ts</code>، فلم أعدّل حالة استخدام واحدة. ولا تُسجَّل القراءة ولا رفض الإذن ولا الدخول، فللدخول سجل الأمان.</li>
  <li><strong>ما يراه المسؤول:</strong> ملخص آخر 24 ساعة: الأعطال، والرفض، ومحاولات الدخول الفاشلة، والإشعارات التي لم تصل، والأسماء المقفلة. ثم الأحداث، ثم سجل التدقيق من الأحدث، ويُصفّى بالعملية. والإذن <code>ops.view</code>، للمسؤول افتراضياً.</li>
</ul>
<p>وسجل التدقيق <code>audit_log</code> أقدم من المراقبة: تضيف إليه كل الوحدات، ولا تعدّله أي وحدة.</p></div>
''' + shots(AR, [
        ("ops-monitoring/screens/1-admin-home.png", "رئيسية المسؤول", "سطر صحة النظام في أعلاها", "رئيسية مسؤول النظام"),
        ("ops-monitoring/screens/2-health.png", "صحة النظام", "بطاقة الحال، ثم آخر 24 ساعة", "صفحة صحة النظام"),
    ]) + note("warn", "المسؤول لا يعرف بالعطل إلا حين يفتح الصفحة. التنبيهات نفسها، وفحص الحياة من خارج النظام، ومؤقت الكشوف الناقصة هي المرحلتان الثانية والثالثة، ولم تُبنيا."))

    # 6.6
    s.append('''<h2 id="s6"><span class="n">6.6</span>الاستجابة للحوادث</h2>
<div class="prose"><p>كتبت في استراتيجية الأمن خطة من عشر خطوات لأي حادث. أجمعها هنا في أربع مراحل:</p></div>
''' + table(["المرحلة","ما أفعله","ما عندي اليوم"], [
        ["الاكتشاف","أوثّق الوقت والأثر، وأحصر الحسابات والجلسات المتأثرة","صفحة صحة النظام، وسجل التدقيق، وسجل الأمان"],
        ["الاحتواء","أبطل الجلسات وأدوّر السر المكشوف، وأمنع الحساب أو المصدر، وأغلق المسارات الحساسة مؤقتاً","تغيير المسؤول لكلمة المرور أو إيقافه الحساب يبطل جلساته كلها"],
        ["الاستعادة","أحتفظ بسجل التدقيق والنسخة الأولى، ثم أسترجع إن تعذر الإصلاح","النسخ اليدوي وتجربة الاسترجاع (<a href=\"#s4\">القسم 6.4</a>)"],
        ["الإغلاق","أبلغ المديرة والمخوّلين، وأوثّق السبب والدرس، وأختبر أن الحادث لا يتكرر","اختبار جديد في الفحص الآلي لكل سبب"],
    ]) + '''<div class="prose"><p>أقرب ما مر بي إلى حادث كان ساعة 15 ديسمبر في <a href="#s4">القسم 6.4</a>، وبياناتها وهمية. لم أكتشفها بمراقبة، فلم تكن موجودة. وكان علاجها قاعدة دائمة لا إصلاحاً واحداً.</p></div>
''' + note("info", "الخطة مكتوبة، ولم يُسمَّ لها مسؤول بعد. اليوم أنا المشغّل الوحيد، ولا بد من اسم ثانٍ قبل البيانات الحقيقية، حتى لا يتوقف كل شيء إن غبت."))

    # 6.7
    s.append('''<h2 id="s7"><span class="n">6.7</span>إطلاق الفروع</h2>
<div class="prose"><p>لا تبدأ الفروع كلها يوم نشر النظام. قررت الإطلاق على مرحلتين:</p>
<ol>
  <li><strong>تجربة في فرع عناقب:</strong> يُدخل فيها المعلمون والمشرفون والإدارة بياناتهم. ومدتها غير محددة، تنتهي حين تنجح.</li>
  <li><strong>بداية موحدة:</strong> بعد نجاح التجربة تحدد الإدارة تاريخاً واحداً تبدأ فيه الفروع كلها ببيانات حقيقية. وتُمسح بيانات التجربة الأسبوعية قبله، فيبدأ فرع عناقب من الصفر مع غيره، وتبقى الحسابات والحلقات والطلاب.</li>
</ol>
<p>والمسح بأمر <code>npm run pilot:reset -w @alshifa/api</code> مع اسم الفرع بعد <code>--branch</code>. يعرض أولاً ما سيُمسح دون أن يمسح شيئاً، ولا يمسح إلا بإضافة <code>--apply</code> وتأكيد اسم الفرع مرة ثانية. ولا أشغّله إلا بعد نسخة جديدة وتجربة استرجاع ناجحة.</p></div>
<h3>أسبوع الإطلاق تحدده المديرة</h3>
<div class="prose"><p>لكل فرع بداية، سبتٌ تختاره المديرة، وتغيّره أو تؤجله أو تلغيه متى شاءت (R27). لا تواريخ ثابتة ولا مدد في أي مكان. والقيد الوحيد ألا تقع البداية بعد أسبوع رُفع، فتقديمها مسموح دائماً، وتأخيرها حتى أول أسبوع مرفوع.</p>
<p>وقبل البداية يغيب الفرع عن لوحة المتابعة والتذكير والشهري وتقرير الداعمين، ولا يُرفع له شيء، ويتدرب مشرفه على الحساب التجريبي. وبعدها يمر بثلاث حالات:</p></div>
''' + fig(flow([("ext", "لم يبدأ", "خارج الأرقام كلها"), ("sys", "المقارنة جارية", "النظام وتقرير واتساب معاً"), ("data", "رسمي", "تقرير النظام وحده")], ["البداية", "بقرارها"]).replace('class="flow"', 'class="flow labeled"'),
        "مخطط 6-3", "حالات الفرع. والتعديل متاح في كل حالة.") + '''
<div class="prose"><p>يبقى تقرير واتساب الشهري القديم يعمل بجوار النظام حتى تقرر المديرة إيقافه لذلك الفرع، بضغطة «تقرير النظام هو الرسمي الآن»، فيصل إشعار إلى مشرفه. ولا قاعدة مثل «شهر واحد» تقرر عنها. وكل ذلك في شاشة واحدة، «الفروع في النظام»، اخترتها من أربعة أشكال (الشكل 3):</p></div>
''' + fig(f'<img class="wide" src="../03-design/screens/branch-status/options.png" alt="أربعة أشكال مرقمة لشاشة حالة الفروع" loading="lazy">', "الشكل 6-4", "الأشكال الأربعة لشاشة «الفروع في النظام»، والمعتمد الثالث: الفروع مجمّعة بحالتها، وبجانب كل فرع إجراؤه."))

    # 6.8
    s.append('''<h2 id="s8"><span class="n">6.8</span>دليل التبديل إلى الإصدار الثاني</h2>
<div class="prose"><p>في 17 ديسمبر بدّلت النسخة المنشورة من الإصدار الأول في <code>prototype/</code> إلى الثاني في <code>markaz_alshifa_system_v2_clean/</code>، مع دمج طلب الدمج 31. وكتبت قبله ورقة أتبعها خطوة خطوة، مدتها نحو عشرين دقيقة، وشرطها أن البيانات وهمية والنظام لم يستعمله غيري. أحتفظ بها لأنها نموذج لأي تبديل قادم:</p></div>
''' + table(["الخطوة","ما فيها"], [
        ["قبل البدء","كل الفحوص ناجحة، وقبول ADR-0017، وتجهيز رابط Transaction pooler. والرابط فيه كلمة مرور القاعدة، فلا يُلصق في ملف ولا في محادثة"],
        ["1. القاعدة","طريقان: ترحيل البيانات الحالية بالترحيلات 0009 إلى 0012، وهو ما نصحت به. أو مسح القاعدة ثم بذرها من جديد"],
        ["2. الدمج","مباشرة بعد الخطوة الأولى، لأن الإصدار الأول المنشور يتوقف منذ تغيّرت قاعدته. ثم يبني Vercel وPages وحدهما في دقيقتين أو ثلاث"],
        ["3. الفحص","سبعة فحوص بعد النشر: <code>/health</code>، ثم علامة الإصدار الثاني في الشريط، ثم شاشة لكل دور، ثم إشعار يُرسل ويُقرأ"],
    ]) + note("info", "قسم الرجوع في الورقة لم يعد صالحاً منذ 23 ديسمبر، حين حذفت <code>prototype/</code> من المستودع. والرجوع إليه اليوم يحتاج استرجاع المجلد من سجل git أولاً.") + '''
<div class="prose"><p>وتعلمت منها شيئين. الأول أن الرجوع جُرّب كاملاً على PGlite لا على Supabase نفسها، فالورقة تقول ذلك صراحة. والثاني أن أكتب الناتج المتوقع لكل أمر، حتى أعرف فوراً إن خرج شيء آخر. الورقة كاملة في <a href="../06-operations/database-switch/README.md">دليل التبديل</a>.</p></div>''')

    s.append(pager(AR, 6, "5 · الاختبار والجودة", "7 · الحالة وخارطة الطريق") + '''
<footer class="foot">
  <span>المصادر: <a href="../03-design/HLD/07-cross-cutting-security.md">استراتيجية الأمن والحماية</a> · <a href="../06-operations/database-switch/README.md">دليل التبديل</a> · <code>vercel.json</code> · <code>pages.yml</code> · <code>.env.example</code></span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="Deployment and operations · Halaqat Tracker Documentation",
 toc=["Environments","Deployment","Configuration and environment variables","Migrate before merge","Monitoring and the audit log","Incident response","Rolling out to the branches","The switch-to-version-2 runbook"],
)

def en_body():
    s = []
    s.append('''<p class="eyebrow">Chapter 6 · As of 25 December 2026</p>
<h1>Deployment and operations</h1>
<p class="lead">This chapter covers where the system runs, how a change gets from my machine to the people using it, how I migrate the database without breaking the live copy, how I know the system is healthy, and how each branch comes on board. In every section I separate what works today from what's still needed before real data.</p>
<dl class="facts">
  <div><dt>Hosting</dt><dd>GitHub Pages · Vercel · Supabase</dd></div>
  <div><dt>Data</dt><dd>Made up, so far</dd></div>
  <div><dt>Backups</dt><dd>Manual before each migration; no daily backup yet</dd></div>
</dl>''')

    # 6.1
    s.append('''<h2 id="s1"><span class="n">6.1</span>Environments</h2>
<div class="prose"><p>The system has three environments, and they differ only in the database. The code is the same, and a single variable, <code>DATABASE_URL</code>, picks the database:</p></div>
''' + table(["Environment","Database","How it starts","Why"], [
        ["Local","PGlite in <code>.data/pglite</code>","<code>npm run dev:api</code> on 8787 and <code>npm run dev:web</code> on 5173","Everyday development, no account or network needed"],
        ["Test","In-memory PGlite per file, and <code>e2e/.data</code> for the screen tests","<code>npm test</code> and <code>npm run e2e</code>, the latter on 8792 and 5198","A fresh database every run that touches nothing else"],
        ["Production","PostgreSQL on Supabase, in Ireland","Deploys by itself after a merge into <code>main</code>","What users open"],
    ]) + '''<div class="prose"><p>I don't have a separate staging environment online. Its job is done by backing up the live database and restoring it into PGlite on my machine before every migration (<a href="#s4">section 6.4</a>).</p>
<p>I put one guard between the environments: if the server finds no <code>DATABASE_URL</code> on Vercel, it stops instead of starting. The disk there is temporary, and a local database on it would lose its data the next time the function starts fresh.</p></div>''')

    # 6.2
    s.append('''<h2 id="s2"><span class="n">6.2</span>Deployment</h2>
<div class="prose"><p>Three platforms on free plans, each with one job. The browser talks only to the server and never learns the database address:</p></div>
''' + fig('<div class="tiers" style="gap:12px">' +
        job("Every user request", [("sys", "The user's phone", "PWA"), ("sys", "Vercel server", "One function · Node 22 · Dublin"), ("data", "Supabase", "PostgreSQL · Ireland")], ["HTTPS", "SQL"]) +
        job("Every merge into <code>main</code>", [("ext", "<code>main</code>", "on GitHub"), ("sys", "Deploy job", "builds the front end"), ("sys", "GitHub Pages", "static files")], ["", ""]) +
        job("At the same time", [("ext", "<code>main</code>", "on GitHub"), ("sys", "Vercel", "builds the server"), ("sys", "The new function", "replaces the old one")], ["", ""]) +
        '</div>', "Figure 6-1", "Where each part runs, and how a change reaches it. The server reaches the database on port 6543. Migrations are on neither path: I apply them before the merge.") + '''
<div class="prose"><ul>
  <li><strong>The front end on GitHub Pages.</strong> The <code>pages.yml</code> job builds it whenever something in the front end or the packages changes, and takes the server address from the repository variable <code>API_URL</code>. That address isn't a secret; every browser sees it. If the variable isn't set, the build stops with a message.</li>
  <li><strong>The server on Vercel.</strong> <code>vercel.json</code> at the repository root builds it with the Build Output API as a single bundled function that receives every request, with a 30-second limit, in the Dublin region next to the database. Work that happens after the response, like a phone notification, is finished with <code>waitUntil</code>, because the function stops once it has replied.</li>
  <li><strong>The database on Supabase.</strong> The server connects through the Transaction pooler on port 6543, because port 5432 didn't answer from the center's network on 5 December. The public key is closed on every table (<a href="05-testing.html#s4">section 5.4</a>).</li>
</ul>
<p>The server started on Render, then I moved it to Vercel on 5 December. Only a small entry point changed in the code, because Hono runs on any platform (ADR-0015).</p></div>''')

    # 6.3
    s.append('''<h2 id="s3"><span class="n">6.3</span>Configuration and environment variables</h2>
<div class="prose"><p>Every setting comes from environment variables, and there are no secret values in the code. The full list is documented in <code>.env.example</code>:</p></div>
''' + table(["Variable","Where it's set","What it does","Secret?"], [
        ["<code>DATABASE_URL</code>","Vercel, and my machine when migrating","The database connection. Empty means local PGlite","Yes"],
        ["<code>ALLOWED_ORIGINS</code>","Vercel","Front-end origins allowed to call the server","No"],
        ["<code>VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code> and <code>VAPID_SUBJECT</code>","Vercel","Phone notifications. Empty means the in-app inbox only","The private key, yes"],
        ["<code>APP_URL</code>","Vercel","The front-end address for links in the email channel, which is switched off","No"],
        ["<code>SEED_PASSWORD</code>","My machine, only when seeding an external database","The password for the made-up accounts, at least 10 characters","Yes"],
        ["<code>PORT</code> and <code>LOCAL_DATA_DIR</code>","My machine and the screen tests","The server port and the PGlite folder","No"],
        ["<code>SKIP_ENV_FILE</code>","My machine","1 means ignore <code>apps/api/.env</code>","No"],
        ["<code>VITE_API_URL</code> and <code>VITE_BASE</code>","The front-end build","The server address, and the path on Pages","No"],
    ]) + note("warn", "If <code>apps/api/.env</code> on my machine holds the live database URL, the local server and the seed script connect to it. So I work locally with <code>SKIP_ENV_FILE=1</code>, and when migrating I put the URL in the PowerShell session only, so it's gone when I close it. The <code>.env</code> file is never committed."))

    # 6.4
    s.append('''<h2 id="s4"><span class="n">6.4</span>Migrate before merge</h2>
<div class="prose"><p>Vercel deploys <code>main</code> as soon as I merge, and it doesn't migrate the database. If I merge a pull request with a migration before applying it, the new server runs against an old database. That happened to me on 15 December: I merged #20, with migration 0008, without migrating, and for about an hour the live server kept asking for a column that didn't exist, until I applied the migration. Since that day I've followed this order:</p></div>
''' + fig(flow([("sys", "Backup", "read-only"), ("data", "Restore test", "in PGlite, with the new migration"), ("sys", "Migrate", "with my approval, from my machine"), ("ext", "Merge", "Vercel and Pages deploy")], ["then", "then", "then"]).replace('class="flow"', 'class="flow labeled"'),
        "Figure 6-2", "The path of every pull request that carries a migration. No step is skipped.") + '''
<div class="prose"><ol>
  <li><strong>Backup:</strong> there's no <code>pg_dump</code> on my machine, so I back up with a Node script over <code>pg</code>, inside a read-only transaction at <code>repeatable read</code> isolation, so every table comes from the same moment. Each table is saved as JSON with an md5 checksum.</li>
  <li><strong>Restore test:</strong> I restore the backup into PGlite with triggers disabled (<code>session_replication_role = replica</code>), then apply the new migration and check the result. The first drill, on 15 December, restored 13 MB in 3 seconds.</li>
  <li><strong>Migrate:</strong> after my approval I run <code>npm run db:migrate</code> from my machine against the live database. Each migration is applied whole or not at all, and is recorded in <code>schema_migrations</code> so it never runs twice.</li>
  <li><strong>Merge:</strong> right after, so Vercel deploys a server that finds its database ready.</li>
</ol></div>
''' + note("risk", "Backups today are manual and happen only before migrations. There's no automatic, encrypted daily backup outside Supabase, and no separate database account for migrations and backups apart from the one the server runs with. The backup script itself isn't in the repository yet. These are among the security controls that haven't started (<a href=\"03-design.html#s8\">section 3.8</a>), and no real data goes in before them."))

    # 6.5
    s.append('''<h2 id="s5"><span class="n">6.5</span>Monitoring and the audit log</h2>
<div class="prose"><p>I wanted the admin to answer one question at a glance: is the system healthy? So I built the first stage of monitoring in #44:</p>
<ul>
  <li><strong>Health check:</strong> <code>GET /health</code> runs <code>select 1</code> against the database, so it fails when the database is down, not just the server.</li>
  <li><strong>Operational events:</strong> the <code>ops_events</code> table (migration 0018) records server failures with the route, the user and the internal message, and rejected writes with the circle, the week and the reason. It keeps no sheet contents and no student data. Events are kept for 90 days, and older ones are deleted with each new one.</li>
  <li><strong>One place records them:</strong> the error handler in <code>app.ts</code>, so I didn't change a single use case. Reads, permission rejections and sign-ins aren't recorded here; sign-ins have the security log.</li>
  <li><strong>What the admin sees:</strong> a summary of the last 24 hours (failures, rejections, failed sign-ins, notifications that didn't arrive, locked usernames), then the events, then the audit log newest first, filterable by operation. The permission is <code>ops.view</code>, given to the admin by default.</li>
</ul>
<p>The audit log, <code>audit_log</code>, is older than monitoring: every module appends to it, and no module edits it.</p></div>
''' + shots(EN, [
        ("ops-monitoring/screens/1-admin-home.png", "Admin home", "The system-health line at the top", "The admin's home screen"),
        ("ops-monitoring/screens/2-health.png", "System health", "A status card, then the last 24 hours", "The system health page"),
    ]) + note("warn", "The admin only learns of a failure by opening the page. The alerts themselves, a liveness check from outside the system, and a timer for missing sheets are stages 2 and 3, and haven't been built."))

    # 6.6
    s.append('''<h2 id="s6"><span class="n">6.6</span>Incident response</h2>
<div class="prose"><p>In the security strategy I wrote a ten-step plan for any incident. Here it is grouped into four stages:</p></div>
''' + table(["Stage","What I do","What I have today"], [
        ["Detect","Record the time and impact, and list the affected accounts and sessions","The system health page, the audit log and the security log"],
        ["Contain","Revoke sessions and rotate any exposed secret, block the account or source, and close sensitive routes for a while","When the admin changes a password or deactivates an account, all its sessions are revoked"],
        ["Recover","Keep the audit log and the first backup, then restore if fixing isn't possible","Manual backups and the restore drill (<a href=\"#s4\">section 6.4</a>)"],
        ["Close","Tell the director and those authorized, write down the cause and the lesson, and test that it can't happen again","A new test in CI for each cause"],
    ]) + '''<div class="prose"><p>The closest I've come to an incident was that hour on 15 December in <a href="#s4">section 6.4</a>, with made-up data. I didn't catch it through monitoring, because there wasn't any yet. And the fix was a standing rule, not a one-off repair.</p></div>
''' + note("info", "The plan is written, but no one has been named to own it. Today I'm the only operator, and a second name is needed before real data, so that nothing stops if I'm away."))

    # 6.7
    s.append('''<h2 id="s7"><span class="n">6.7</span>Rolling out to the branches</h2>
<div class="prose"><p>The branches don't all start on the day the system goes live. I decided on a rollout in two stages:</p>
<ol>
  <li><strong>A pilot at the Anaqib branch:</strong> its teachers, supervisors and management all enter data. It has no fixed length; it ends when it succeeds.</li>
  <li><strong>A common start:</strong> once the pilot succeeds, management sets one date on which every branch starts with real data. The pilot's weekly data is wiped before that date, so Anaqib starts from zero with the others, while accounts, circles and students stay.</li>
</ol>
<p>The wipe is the command <code>npm run pilot:reset -w @alshifa/api</code>, with the branch name after <code>--branch</code>. It first shows what it would wipe without wiping anything, and only wipes when you add <code>--apply</code> and confirm the branch name a second time. I run it only after a fresh backup and a successful restore test.</p></div>
<h3>The director sets the go-live week</h3>
<div class="prose"><p>Each branch has a start: a Saturday the director picks, and can change, postpone or clear whenever she likes (R27). There are no fixed dates or durations anywhere. The one limit is that the start can't fall after a submitted week: moving it earlier is always allowed, and moving it later only up to the first submitted week.</p>
<p>Before its start, a branch is left out of the dashboard, reminders, the monthly report and the donor report; nothing can be submitted for it, and its supervisor practises on the demo account. After it, the branch moves through three states:</p></div>
''' + fig(flow([("ext", "Not started", "Left out of every figure"), ("sys", "Comparison running", "The system and the WhatsApp report side by side"), ("data", "Official", "The system's report alone")], ["start", "her call"]).replace('class="flow"', 'class="flow labeled"'),
        "Figure 6-3", "A branch's states. Editing is available in every state.") + '''
<div class="prose"><p>The old monthly WhatsApp report keeps running alongside the system until the director decides to stop it for that branch, with one tap on “the system's report is now official”, which notifies the branch's supervisor. No rule like “one month” decides for her. All of this sits on one screen, “branches in the system”, which I picked from four layouts (layout 3):</p></div>
''' + fig(f'<img class="wide" src="../../03-design/screens/branch-status/options.png" alt="Four numbered layouts for the branch status screen" loading="lazy">', "Figure 6-4", "The four layouts for the “branches in the system” screen; the third was chosen: branches grouped by state, each with its action beside it."))

    # 6.8
    s.append('''<h2 id="s8"><span class="n">6.8</span>The switch-to-version-2 runbook</h2>
<div class="prose"><p>On 17 December I switched the live system from version 1 in <code>prototype/</code> to version 2 in <code>markaz_alshifa_system_v2_clean/</code>, by merging #31. Beforehand I wrote a page to follow step by step. It took about twenty minutes, and it required that the data was made up and that no one but me had used the system. I keep it as a model for any future switch:</p></div>
''' + table(["Step","What it covers"], [
        ["Before starting","All checks green, ADR-0017 accepted, and the Transaction pooler URL ready. The URL contains the database password, so it never goes into a file or a chat"],
        ["1. The database","Two paths: migrate the existing data with migrations 0009 to 0012, which I recommended; or wipe the database and seed it again"],
        ["2. The merge","Straight after step 1, because the live version 1 stops working once its database changes. Vercel and Pages then build by themselves in two or three minutes"],
        ["3. The checks","Seven checks after deployment: <code>/health</code>, then the version 2 mark in the top bar, then one screen per role, then a notice that's sent and read"],
    ]) + note("info", "The page's rollback section has been out of date since 23 December, when I deleted <code>prototype/</code> from the repository. Going back now would first mean restoring that folder from git history.") + '''
<div class="prose"><p>I learned two things from it. First, the rollback was tested end to end on PGlite, not on Supabase itself, and the page says so plainly. Second, I now write down the expected output of every command, so I know at once if something else comes out. The full page is in <a href="../../06-operations/database-switch/README.md">the switch runbook</a> (Arabic).</p></div>''')

    s.append(pager(EN, 6, "5 · Testing and quality", "7 · Status and roadmap") + '''
<footer class="foot">
  <span>Sources (Arabic): <a href="../../03-design/HLD/07-cross-cutting-security.md">security and protection strategy</a> · <a href="../../06-operations/database-switch/README.md">switch runbook</a> · <code>vercel.json</code> · <code>pages.yml</code> · <code>.env.example</code></span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[6]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[6])]:
    write(out, page(L, 6, fn(), sprite(src)))
