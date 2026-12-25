# يبني صفحة الفصل الأول بالعربية والإنجليزية.
from site_kit import *

AR = dict(AR_BASE,
 title="الاستكشاف وفهم السياق · توثيق نظام متابعة الحلقات",
 toc=["المركز","الهيكل التنظيمي","كيف استكشفت","الوضع الحالي","المشكلة","تحليل الفجوات","أصحاب المصلحة والقيود","الوضع المستهدف ونطاق الإصدار الأول","ما انتقل إلى المتطلبات"],
)

def ar_body():
    s = []
    s.append('''<p class="eyebrow">الفصل 1 · من 1 إلى 4 ديسمبر 2026</p>
<h1>الاستكشاف وفهم السياق</h1>
<p class="lead">قبل أن أكتب سطراً من الشيفرة أردت أن أفهم كيف يعمل المركز فعلاً: من يكتب المعلومة، وأين تذهب، ومتى تصل إلى المديرة، وأين تضيع في الطريق. في هذا الفصل ما خرجت به من الأيام الأربعة الأولى.</p>
<dl class="facts">
  <div><dt>المدة</dt><dd>1 – 4 ديسمبر 2026</dd></div>
  <div><dt>المصادر</dt><dd>استبيانان، واستمارة، وتقرير ورقي، وجولتا تحقق</dd></div>
  <div><dt>المخرج</dt><dd>بيان المشكلة، واعتمدته المديرة</dd></div>
</dl>''')

    # 1.1
    s.append('''<h2 id="s1"><span class="n">1.1</span>المركز</h2>
<div class="prose">
<p>مركز الشفاء لتعليم القرآن الكريم وعلومه مؤسسة تعليمية وخيرية في عزلة بني جعفر، بمديرية جبل حبشي في محافظة تعز. بدأ عام 2018 بحلقة واحدة، ثم كبر سنة بعد سنة حتى صار ستة فروع في قرى المنطقة، فيها نحو خمسين حلقة يدرّس فيها نحو 53 معلماً ومعلمة.</p>
<p>تعليم القرآن هو العمل الأساسي: حفظ ومراجعة لكل الأعمار، من الأطفال إلى الكبار، ومن الطالبات الصغيرات إلى الأمهات. ومع الأمهات برنامج لمحو الأمية أيضاً. وحول الحلقات أنشطة أخرى:</p>
<ul>
  <li>دورات لتأهيل المعلمين والمعلمات، ودورات للأطفال في الهجاء ومبادئ التجويد.</li>
  <li>مسابقات واختبارات بين الفروع، وحفل سنوي لتكريم من ختموا القرآن.</li>
  <li>مساعدات للأسر المحتاجة، ومساعدة شهرية للأيتام، وكسوة العيد.</li>
  <li>ترميم المساجد وتشغيلها.</li>
</ul>
<p>كتبت هذا كله في وصف لطبيعة المركز التعريفية والتشغيلية حتى أرى الصورة كاملة. ثم اخترت منها جزءاً واحداً للإصدار الأول هو متابعة الحلقات، وبقي الباقي في الرؤية (<a href="#s8">1.8</a>).</p>
</div>''')

    # 1.2
    org = '''<div class="org">
  <div class="node sys"><b>المديرة</b><span>خارج اليمن · تدير المركز عن بُعد</span></div>
  <div class="down"></div><span class="via">واتساب</span><div class="down"></div>
  <div class="org-split">
    <div><div class="node ext"><b>المسؤول المالي</b><span>مدينة تعز · الرواتب والمساعدات والمشتريات</span></div></div>
    <div>
      <div class="node data"><b>مشرفو الفروع</b><span>في القرية · المشرف قد يتولى أكثر من فرع</span></div><div class="down"></div>
      <div class="node"><b>6 فروع</b></div><div class="down"></div>
      <div class="node"><b>نحو 50 حلقة</b><span>لكل حلقة معلم أو معلمة</span></div><div class="down"></div>
      <div class="node"><b>الطلاب والطالبات</b><span>أطفال وكبار وأمهات</span></div>
    </div>
    <div><div class="node out"><b>إشراف تأهيل الحافظين</b><span>الطلاب المتقدمون في الحفظ</span></div></div>
  </div>
</div>'''
    s.append('''<h2 id="s2"><span class="n">1.2</span>الهيكل التنظيمي</h2>
<div class="prose">
<p>وجدت الإدارة موزعة على ثلاثة أماكن:</p>
<ul>
  <li><strong>المديرة</strong> خارج اليمن، وتدير المركز كله عن بُعد: تتابع المشرفين والمسؤول المالي، وتصدر التوجيهات والتكليفات.</li>
  <li><strong>المسؤول المالي</strong> في مدينة تعز: يستلم المبالغ من المديرة أو من الداعمين مباشرة، ويصرف الرواتب والمساعدات، ويشتري الاحتياجات، ويسجّل النفقات.</li>
  <li><strong>مشرفو الفروع</strong> في القرية: يتابع كل مشرف حلقات فرعه ومعلميها وطلابها، ويرفع التقارير إلى المديرة.</li>
</ul>
<p>والقناة بين الأماكن الثلاثة واحدة هي واتساب. فيه تصل التقارير والصور والتعليمات، وفيه تُطلب المبالغ وتُرسل التكليفات.</p>
</div>''' + fig(org, "مخطط 1-1", "الهيكل التنظيمي كما وجدته. الإطار المتقطع دور خارج الإصدار الأول.") + '''
<div class="note warn"><svg class="icon"><use href="#i-alert"/></svg><p style="margin:0">وثيقة متطلبات الإصدار الأول تذكر ثمانية فروع بخمسة مشرفين. صححت العدد إلى ستة في 24 ديسمبر 2026. والبيانات الوهمية في النظام ما زالت ثمانية فروع، ولا أثر لذلك في الشيفرة لأن الفرع يُضاف من الإعدادات.</p></div>''')

    # 1.3
    s.append('''<h2 id="s3"><span class="n">1.3</span>كيف استكشفت</h2>
<div class="prose">
<p>المديرة خارج اليمن، والمشرفون في قرى إنترنتها ضعيف، فلم يكن جمعهم في اجتماع واحد ممكناً. لذلك كتبت أسئلة يجيب عنها كل واحد في وقته، ثم راجعت ما فهمته مع المديرة في جولتين قصيرتين.</p>
</div>''' + table(["التاريخ","المصدر","من أجاب","ما أخذته منه"], [
        ["1 ديسمبر","استبيان إدارة المركز","المديرة","ما تريد أن تعرفه دون أن تسأل أحداً، وأولوياتها، وقراراتها في النطاق"],
        ["1 – 2 ديسمبر","استبيان مشرفي الفروع","ثلاثة من المشرفين","كيف يُعدّ التقرير اليوم، وكم يأخذ من الوقت، والأجهزة، والإنترنت"],
        ["1 ديسمبر","استمارة استكمال بيانات المركز","أحد المشرفين","الفروع والحلقات ومن يشرف على كل فرع"],
        ["28 سبتمبر","التقرير الشهري الورقي لإحدى الحلقات","—","أعمدة التقرير ومشكلاته، وعليه بنيت الحقول لاحقاً"],
        ["4 ديسمبر","جولتا التحقق والمتابعة","المديرة","حسم ما بقي: التعريفات، والإعدادات، وحدود النطاق"],
    ]) + '''<div class="prose">
<p>وفي اليوم نفسه، 4 ديسمبر 2026، كتبت <a href="../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx">وثيقة متطلبات الإصدار الأول</a> واعتمدتها المديرة.</p>
</div>
<div class="note info"><svg class="icon"><use href="#i-info"/></svg><p style="margin:0">الإجابات الأصلية والكشوف وصورها فيها أسماء حقيقية، فهي محفوظة عندي خارج المستودع ولا تدخله. ما في هذا الفصل وصف لها، لا نسخة منها.</p></div>''')

    # 1.4
    journey = flow([
        ("", "دفتر المعلم", "يكتب فيه الحضور والحفظ"),
        ("", "كشف المشرف", "بخط اليد أو كشف منظم، لكل حلقة"),
        ("ext", "واتساب", "صورة الكشف أو ملفه، مرة في الشهر"),
        ("risk", "المديرة", "تجمع الأرقام بيدها: ساعة إلى 3 ساعات لكل فرع"),
    ])
    money = flow([
        ("sys", "المديرة أو الداعم", "يرسل المبلغ"),
        ("ext", "المسؤول المالي", "يصرف ويشتري ويسجّل"),
        ("", "المشرفون", "يستلمون مبالغ الرواتب"),
        ("", "المعلمون", "يوزّع كل مشرف على معلمي فرعه"),
    ])
    s.append('''<h2 id="s4"><span class="n">1.4</span>الوضع الحالي</h2>
<h3>رحلة التقرير</h3>
<div class="prose"><p>تتبعت المعلومة من الحلقة حتى تصل إلى المديرة، فوجدتها تمر بأربع محطات:</p></div>
''' + fig(journey, "مخطط 1-2", "رحلة التقرير اليدوي. تصل المعلومة مرة في الشهر، وكل محطة تعيد كتابتها بطريقتها.") + '''
<div class="prose"><p>وإذا سأل داعم عن أرقام فترة ما، احتاج الجواب يوماً كاملاً.</p></div>
<h3>التقرير الورقي</h3>
<div class="prose"><p>أخذت تقريراً شهرياً ورقياً لإحدى الحلقات وقرأته عموداً عموداً:</p></div>
''' + table(["العمود","ما يُكتب فيه","ما وجدته"], [
        ["الحلقة والمعلم","اسم الحلقة ومعلمها","—"],
        ["التاريخ","شهر التقرير","التقرير شهري، فلا يظهر ما جرى في كل أسبوع"],
        ["أسماء الطلاب","الاسم","لا رقم للطالب، فلا أعرف إن كان الاسم في كشفين طالباً واحداً"],
        ["الحفظ","السورة التي وصل إليها","نص حر يكتبه كل معلم بطريقته"],
        ["المراجعة","السورة التي وصل إليها في المراجعة","نص حر كذلك"],
        ["الغياب","عدد أيام الغياب","لا يفرّق بين الغياب بعذر والغياب دونه"],
        ["العمر","—","عمود فارغ"],
        ["التقدير","تقدير الطالب","—"],
    ]) + '''<div class="prose"><p>والنتيجة أن الأعداد لم تتطابق بين مصدرين، ولم يكن عند المركز رقم واحد يثق به لعدد طلابه.</p></div>
<h3>الدورة المالية والإدارية</h3>
<div class="prose"><p>وثّقتها لأفهم السياق، وهي خارج الإصدار الأول. تحدد المديرة الرواتب وزياداتها وحدها. ويرسل المسؤول المالي مبالغ الرواتب إلى المشرفين، فيوزعها كل مشرف على معلمي فرعه. أما النفقات فيسجلها المسؤول المالي، ويرسل تقريرها حين تطلبه المديرة أو بعد عملية شراء. ولا سجل مركزياً يبيّن ما خُصص لكل موظف وما صُرف له.</p></div>
''' + fig(money, "مخطط 1-3", "مسار المال كما وجدته. لا يدخل الإصدار الأول، ووثّقته لأنه يفسّر دور المشرف."))

    # 1.5
    chain_items = ["بيانات موزعة بين الورق والصور والمحادثات","إدخال ومتابعة باليد","بيانات غير مترابطة","تجميع وتحليل صعبان","تقارير متأخرة","رؤية ضعيفة عند الإدارة","متابعة ومقارنة صعبتان","قرارات لا تستند إلى بيانات"]
    chain = '<ol class="chain">' + "".join(f'<li><div class="node"><b>{x}</b></div></li>' for x in chain_items) + "</ol>"
    s.append('''<h2 id="s5"><span class="n">1.5</span>المشكلة</h2>
<div class="prose"><p>صغت بيان المشكلة مما سبق، وراجعته مع المديرة حتى اعتمدته:</p></div>
<blockquote class="quote"><p>تتابع إدارة مركز الشفاء ثمانية فروع ونحو خمسين حلقة عن بُعد، لكن معلومات الطلاب وحضورهم وحفظهم تُكتب في دفاتر ورقية ومجموعات واتساب، وتصل الإدارة مرة في الشهر بصيغ مختلفة عبر المشرفين، دون سجل موحد أو تعريفات مشتركة. يؤثر ذلك على قدرة الإدارة على معرفة أرقامها الصحيحة ومتابعة الحضور والحفظ، ويجعل تقارير الداعمين عملاً يستغرق ساعات. والحل الناجح يجعل الأرقام الأساسية متاحة للإدارة في أي وقت من مصدر واحد، دون أن يزيد عمل المشرفين والمعلمين، ومع ضعف الإنترنت والكهرباء.</p>
<footer>بيان المشكلة كما اعتمدته المديرة في 4 ديسمبر 2026. والفروع اليوم ستة.</footer></blockquote>
<div class="prose"><p>جوهر المشكلة ليس غياب البيانات. المعلم يكتب، والمشرف يرسل كل شهر. المشكلة أن ما يُكتب لا يتحول إلى رقم تثق به الإدارة.</p>
<p>ولما رتبت الأسباب وجدت كل واحد منها ينتج الذي بعده:</p></div>
''' + fig(chain, "مخطط 1-4", "سلسلة السبب والأثر. أبدأ الحل من الحلقة الأولى: مصدر واحد للبيانات."))

    # 1.6
    IN, PART, VIS = B("done","داخل"), B("part","جزئي"), B("vision","رؤية")
    s.append('''<h2 id="s6"><span class="n">1.6</span>تحليل الفجوات</h2>
<div class="prose"><p>قارنت ما يجري اليوم بما تحتاجه الإدارة، مجالاً مجالاً، ثم رتبت الفجوات بالأولوية. العمود الأخير يبيّن هل دخلت الفجوة الإصدار الأول.</p></div>
''' + table(["المجال","اليوم","المطلوب","الأولوية","الإصدار الأول"], [
        ["البيانات","ورق وصور ومحادثات","مصدر واحد","حرجة",IN],
        ["الطلاب","أسماء في كشوف ورقية","سجل لكل طالب برقم فريد","حرجة",IN],
        ["انتقال الطالب","ينتقل الاسم ويضيع ما قبله","سجل يتبع الطالب أينما انتقل","حرجة",IN],
        ["الحضور","عدد الغياب آخر الشهر","سجل يفرّق العذر ويمكن تحليله","حرجة",IN],
        ["الحفظ والمراجعة","نص حر","صيغة واحدة: الوحدة، ومن، وإلى","حرجة",IN],
        ["التقارير","تُجمع باليد كل شهر","تُستخرج من البيانات","حرجة",IN],
        ["الصلاحيات","لا ضابط لمن يرى ماذا","كل مستخدم يرى نطاقه","حرجة",IN],
        ["انقطاع الاتصال","يضيع ما أُدخل","لا يضيع شيء","حرجة",IN],
        ["الختم","متابعة خاصة خارج أي سجل","دورة ختم موثقة",'حرجة',PART + "<small>حالة «خاتم» فقط</small>"],
        ["التقييم","تقدير في الكشف الشهري","سجل تقييمات عبر الزمن","مهمة",PART + "<small>تقدير أسبوعي</small>"],
        ["الإشعارات","رسائل باليد","تنبيه بالأحداث المهمة","مهمة",IN],
        ["أداء المشرفين","انطباع شخصي","مؤشرات محسوبة","مهمة",PART + "<small>من رفع ومن لم يرفع</small>"],
        ["الوثائق","صور في واتساب","أرشيف منظم","مهمة",VIS],
        ["الرواتب","مبلغ يوزَّع دون سجل","سجل مالي واضح","مهمة",VIS],
    ]) + '''<div class="prose"><p>وأظهر التحليل أن هذه الفجوات ليست مستقلة. تجمعها خمسة أسباب جذرية: لا مصدر مركزياً للبيانات، والبيانات غير مترابطة، والعمل اليدوي كثير، ولا شيء يُقاس، والتقارير تُجمع بعد العمل بدل أن تخرج منه.</p></div>''')

    # 1.7
    s.append('''<h2 id="s7"><span class="n">1.7</span>أصحاب المصلحة والقيود</h2>
''' + table(["صاحب المصلحة","علاقته بالنظام","يستعمل الإصدار الأول","ما يحتاجه"], [
        ["المديرة","صاحبة القرار والاعتماد",B("done","نعم"),"أرقام المركز في أي وقت دون أن تسأل، واعتماد تقرير الشهر"],
        ["مسؤول النظام","الإعداد والتشغيل، وهو أنا",B("done","نعم"),"إعداد الفروع والحسابات والكشوف الأولى، ونظام يديره شخص واحد"],
        ["مشرفو الفروع","ينقلون عمل الحلقات إلى الإدارة",B("done","نعم"),"إدخال سريع لا يزيد عملهم، ويعمل مع ضعف الإنترنت"],
        ["المعلمون","يكتبون الحضور والحفظ",B("part","لا") + "<small>صاروا مستخدمين في الإصدار الثاني</small>","ألا يتغير عملهم في البداية"],
        ["المسؤول المالي","الرواتب والنفقات",B("vision","لا"),"خارج الإصدار الأول"],
        ["إشراف تأهيل الحافظين","الطلاب المتقدمون",B("vision","لا"),"خارج الإصدار الأول"],
        ["الطلاب وأسرهم","أصحاب البيانات",B("vision","لا"),"حماية بياناتهم، وبيانات الطالبات والأمهات خاصة"],
        ["الداعمون","يتلقون تقريراً خارج النظام",B("vision","لا"),"أرقام مجمّعة، دون أسماء أسر ولا صور وجوه"],
    ]) + '''<h3>القيود</h3>
<div class="prose"><p>هذه القيود حكمت كل قرار جاء بعدها، أكثر من حجم البيانات نفسه:</p></div>
''' + table(["القيد","ما وجدته","ما ألزمني به"], [
        ["الإنترنت والكهرباء","الإنترنت ضعيف جداً في الإدارة ومعظم الفروع، والكهرباء تنقطع","يعمل الإدخال دون اتصال حتى 7 أيام، ويُرسل دون تكرار"],
        ["كلفة البيانات","باقات الإنترنت من مخاوف المشرفين","رفع أسبوع الحلقة لا يتجاوز بضع مئات من الكيلوبايت"],
        ["الأجهزة","المشرفون يستعملون جوالات أندرويد شخصية","تطبيق ويب يعمل على الجوال، ومتصفح للإدارة"],
        ["المهارات","لا أحد يُحسن الحاسوب اليوم","يتعلم المشرف في جلسة لا تتجاوز ساعتين، والإدخال اختيار لا كتابة"],
        ["الوقت","وقت المشرف أقل من ساعة إلى ساعتين في الأسبوع","حلقة من 20 طالباً في 3 دقائق أو أقل"],
        ["الكلفة","ميزانية المركز محدودة","التجهيز أقل من 500 دولار، والتشغيل 20 – 50 دولاراً في الشهر"],
        ["التشغيل","مسؤول تقني واحد، وهو أنا","أقل عدد ممكن من الأجزاء المتحركة"],
    ]))

    # 1.8
    ins = ["سجل الفروع والحلقات والمعلمين والطلاب، برقم فريد لكل طالب","رفع كشوف الطلاب الحالية","تقرير أسبوعي لكل حلقة: من الواجهة أو Excel","العمل مع ضعف الإنترنت","إشعار للإدارة بكل رفع","لوحة أرقام لكل فرع","تنبيه المنقطع، ونقل الطالب مع سجله","تقرير الشهر مستنبط من الأسابيع، مع اعتماده","تقرير الداعمين عند الطلب"]
    outs = [("حسابات المعلمين", B("part","دخل في الإصدار الثاني")),("الرواتب والمصروفات والعهد",""),("المساعدات وكفالة الأيتام",""),("برامج الأمهات والتدريب والكسوة والمساجد",""),("دورة الختم وإشراف الحافظين",""),("الوثائق ومكتبة الصور والمقاطع",""),("حسابات أولياء الأمور وبيانات الأسر",""),("التعليم عن بُعد وتحديث موقع المركز","")]
    scope = ('<div class="scope"><div class="in"><h4><svg class="icon"><use href="#i-check"/></svg>داخل الإصدار الأول</h4><ul>'
             + "".join(f"<li>{x}</li>" for x in ins) + '</ul></div><div class="out"><h4><svg class="icon"><use href="#i-map"/></svg>في الرؤية، خارج الإصدار الأول</h4><ul>'
             + "".join(f"<li><span>{x}</span>{b}</li>" for x, b in outs) + "</ul></div></div>")
    s.append('''<h2 id="s8"><span class="n">1.8</span>الوضع المستهدف ونطاق الإصدار الأول</h2>
<div class="prose">
<p>رسمت أولاً الصورة الكاملة التي يمكن أن يصل إليها المركز: كل فرع وحلقة ومعلم وطالب في مكان واحد، ومعها الحضور والحفظ والتقييم والختم والدورات والتقارير والوثائق والرواتب ومؤشرات الأداء، والمديرة تتابع ذلك كله عن بُعد. وكتبتها في وثيقة الرؤية الكاملة للمركز.</p>
<p>ثم سألت نفسي: ما أصغر جزء منها يحل مشكلة المديرة الأولى؟ فكان الجواب: الحضور والحفظ والمراجعة، من الحلقة إلى الإدارة، في تقرير أسبوعي يُستخرج منه الشهري.</p>
</div>
''' + fig(scope, "مخطط 1-5", "الرؤية الكاملة مقابل ما اقتطعته منها للإصدار الأول، كما حددته المديرة في 4 ديسمبر 2026.") + '''
<div class="prose">
<p>وخرجت من هذه المرحلة بقرارين آخرين:</p>
<ul>
  <li><strong>لا يتغير عمل المعلمين في الإصدار الأول.</strong> يبقى دفترهم كما هو، والمشرف ينقل منه.</li>
  <li><strong>أبدأ بفرع عناقب وحده.</strong> وشرط التعميم أن يرفع مشرفه أسابيعه الأربعة في موعدها، وأن يُعتمد تقرير الشهر دون تجميع يدوي، وأن يطابق عدد الطلاب في النظام العدّ في الفرع. ثم صار موعد إطلاق كل فرع قراراً للمديرة تحدده وتغيّره متى شاءت، وأشرح ذلك في الفصل الثاني.</li>
</ul>
</div>''')

    # 1.9
    s.append('''<h2 id="s9"><span class="n">1.9</span>ما انتقل إلى المتطلبات</h2>
<div class="prose"><p>خرجت من الأيام الأربعة بخمسة أشياء، ودخلت كلها في وثيقة متطلبات الإصدار الأول:</p></div>
''' + table(["ما خرجت به","أين ذهب"], [
        ["بيان المشكلة المعتمد","القسم الأول من وثيقة الإصدار الأول"],
        ["أربعة أهداف لكل منها مقياس (هـ-1 إلى هـ-4)","الفصل الثاني: الأهداف ومقاييس النجاح"],
        ["القيود","المتطلبات غير الوظيفية، ثم المتطلبات المعمارية المهمة"],
        ["أعمدة التقرير الورقي ومشكلاته","حقول السجل الأسبوعي، وصيغة واحدة للحفظ والمراجعة"],
        ["حدود النطاق وخطة التجربة","نطاق الإصدار الأول وخطة التجربة في الوثيقة"],
    ]) + '''<div class="prose"><p>وبقيت أسئلة حسمتها مع المديرة في جولة الاستيضاح يوم 5 ديسمبر، منها بداية الأسبوع واتجاه الحفظ وقفل الأسبوع بعد رفعه. وهي أول ما يأتي في الفصل الثاني.</p></div>''')

    s.append('''''' + pager(AR, 1, 'الرئيسية', '2 · تحليل المتطلبات') + '''
<footer class="foot">
  <span>المصادر: <a href="../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx">وثيقة متطلبات الإصدار الأول</a> · <a href="../00-sources/README.md">جرد المصادر</a> · <a href="../02-requirements/requirements-analysis.md">تحليل المتطلبات</a></span>
</footer>''')
    return "\n\n".join(s)

# ───────────────────────── English ─────────────────────────
EN = dict(EN_BASE,
 title="Discovery and context · Halaqat Tracker Documentation",
 toc=["The center","Organization","How I ran discovery","How things work today","The problem","Gap analysis","Stakeholders and constraints","Target state and version 1 scope","What moved into requirements"],
)

def en_body():
    s = []
    s.append('''<p class="eyebrow">Chapter 1 · 1 to 4 December 2026</p>
<h1>Discovery and context</h1>
<p class="lead">Before writing a line of code I wanted to understand how the center really works: who writes the information down, where it goes, when it reaches the director, and where it gets lost on the way. This chapter is what I came away with from those first four days.</p>
<dl class="facts">
  <div><dt>Duration</dt><dd>1–4 December 2026</dd></div>
  <div><dt>Sources</dt><dd>Two questionnaires, a form, a paper report, two review rounds</dd></div>
  <div><dt>Output</dt><dd>The problem statement, approved by the director</dd></div>
</dl>''')

    s.append('''<h2 id="s1"><span class="n">1.1</span>The center</h2>
<div class="prose">
<p>Al-Shifa Center for Quran Teaching is an educational and charitable organization in Bani Ja'far, in the Jabal Habashi district of Taiz, Yemen. It started in 2018 with a single circle and grew year after year. Today it has six branches across the area's villages, with about fifty circles and about 53 teachers, men and women.</p>
<p>Teaching the Quran is the core work: memorization and review for every age, from young children to adults, and from young girls to mothers. The mothers' program also includes literacy classes. Around the circles there is more:</p>
<ul>
  <li>Training courses for teachers, and courses for children in reading and the basics of tajweed.</li>
  <li>Competitions and tests between branches, and a yearly ceremony for students who completed the Quran.</li>
  <li>Aid for families in need, a monthly allowance for orphans, and Eid clothing.</li>
  <li>Restoring and running mosques.</li>
</ul>
<p>I wrote all of this down in a description of the center and how it operates, so I could see the full picture. Then I picked one part of it for version 1, tracking the circles, and left the rest in the long-term vision (<a href="#s8">1.8</a>).</p>
</div>''')

    org = '''<div class="org">
  <div class="node sys"><b>Director</b><span>Outside Yemen · runs the center remotely</span></div>
  <div class="down"></div><span class="via">WhatsApp</span><div class="down"></div>
  <div class="org-split">
    <div><div class="node ext"><b>Finance officer</b><span>Taiz city · salaries, aid, purchases</span></div></div>
    <div>
      <div class="node data"><b>Branch supervisors</b><span>In the villages · one may cover several branches</span></div><div class="down"></div>
      <div class="node"><b>6 branches</b></div><div class="down"></div>
      <div class="node"><b>About 50 circles</b><span>One teacher per circle</span></div><div class="down"></div>
      <div class="node"><b>Students</b><span>Children, adults, mothers</span></div>
    </div>
    <div><div class="node out"><b>Advanced memorizers supervision</b><span>Students close to completing the Quran</span></div></div>
  </div>
</div>'''
    s.append('''<h2 id="s2"><span class="n">1.2</span>Organization</h2>
<div class="prose">
<p>I found the management spread across three places:</p>
<ul>
  <li><strong>The director</strong> lives outside Yemen and runs the whole center remotely. She follows up with the supervisors and the finance officer and sends out instructions.</li>
  <li><strong>The finance officer</strong> works in Taiz city: receiving money from the director or straight from donors, paying salaries and aid, buying what the center needs, and recording the expenses.</li>
  <li><strong>The branch supervisors</strong> live in the villages. Each one follows the circles, teachers and students of a branch and reports to the director.</li>
</ul>
<p>All three places talk over one channel, WhatsApp. Reports, photos and instructions arrive there, and money requests and assignments go out there.</p>
</div>''' + fig(org, "Figure 1-1", "The organization as I found it. The dashed box is a role outside version 1.") + '''
<div class="note warn"><svg class="icon"><use href="#i-alert"/></svg><p style="margin:0">The version 1 requirements document mentions eight branches and five supervisors. I corrected the number to six on 24 December 2026. The demo data in the system still has eight branches. The code is not affected, because branches are added from the settings.</p></div>''')

    s.append('''<h2 id="s3"><span class="n">1.3</span>How I ran discovery</h2>
<div class="prose">
<p>The director is outside Yemen and the supervisors live in villages with weak internet, so getting everyone into one meeting was not possible. I wrote questions that each person could answer in their own time, then went over what I had understood with the director in two short rounds.</p>
</div>''' + table(["Date","Source","Answered by","What I took from it"], [
        ["1 Dec","Center management questionnaire","The director","What she wants to know without asking anyone, her priorities, her scope decisions"],
        ["1–2 Dec","Branch supervisors questionnaire","Three supervisors","How the report is prepared today, how long it takes, devices, internet"],
        ["1 Dec","Center data form","One supervisor","Branches, circles, and who supervises each branch"],
        ["28 Sep","A circle's paper monthly report","—","The report's columns and their problems; I later built the data fields on it"],
        ["4 Dec","Two review and follow-up rounds","The director","Settling what was left: definitions, settings, scope boundaries"],
    ]) + '''<div class="prose">
<p>On the same day, 4 December 2026, I wrote the <a href="../../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx">version 1 requirements document</a> (Arabic) and the director approved it.</p>
</div>
<div class="note info"><svg class="icon"><use href="#i-info"/></svg><p style="margin:0">The original answers, the paper sheets and their photos contain real names. I keep them outside the repository and they never enter it. This chapter describes them; it does not copy them.</p></div>''')

    journey = flow([
        ("", "Teacher's notebook", "Attendance and memorization"),
        ("", "Supervisor's sheet", "Handwritten or a printed table, per circle"),
        ("ext", "WhatsApp", "A photo or file of the sheet, once a month"),
        ("risk", "Director", "Adds up the numbers by hand: 1 to 3 hours per branch"),
    ])
    money = flow([
        ("sys", "Director or donor", "Sends the money"),
        ("ext", "Finance officer", "Pays, buys, records"),
        ("", "Supervisors", "Receive the salary money"),
        ("", "Teachers", "Each supervisor pays the branch's teachers"),
    ])
    s.append('''<h2 id="s4"><span class="n">1.4</span>How things work today</h2>
<h3>The report's journey</h3>
<div class="prose"><p>I followed the information from the circle to the director and found it passes through four stops:</p></div>
''' + fig(journey, "Figure 1-2", "The manual report's journey. The information arrives once a month, and each stop rewrites it in its own way.") + '''
<div class="prose"><p>When a donor asked for the numbers of a given period, the answer took a full day.</p></div>
<h3>The paper report</h3>
<div class="prose"><p>I took one circle's paper monthly report and read it column by column:</p></div>
''' + table(["Column","What goes in it","What I found"], [
        ["Circle and teacher","Circle name and its teacher","—"],
        ["Date","The report's month","The report is monthly, so what happened in each week is invisible"],
        ["Student names","The name","No student ID, so I can't tell whether a name on two sheets is the same student"],
        ["Memorization","The surah the student reached","Free text, each teacher writes it their own way"],
        ["Review","The surah reached in review","Free text as well"],
        ["Absence","Number of days absent","No difference between excused and unexcused absence"],
        ["Age","—","Always empty"],
        ["Grade","The student's grade","—"],
    ]) + '''<div class="prose"><p>The result: counts didn't match between two sources, and the center had no single number it could trust for how many students it has.</p></div>
<h3>The financial and administrative cycle</h3>
<div class="prose"><p>I documented it to understand the context; it is outside version 1. The director alone sets salaries and raises. The finance officer sends the salary money to the supervisors, and each supervisor pays the teachers of their branches. The finance officer records expenses and sends a report when the director asks, or after a purchase. There is no central record of what was allocated to each employee and what was actually paid.</p></div>
''' + fig(money, "Figure 1-3", "How money flows today. Not part of version 1; I documented it because it explains the supervisor's role."))

    chain_items = ["Data scattered across paper, photos and chats","Manual entry and follow-up","Data that doesn't connect","Hard to compile and analyze","Late reports","Weak view for management","Hard to follow up and compare","Decisions not based on data"]
    chain = '<ol class="chain">' + "".join(f'<li><div class="node"><b>{x}</b></div></li>' for x in chain_items) + "</ol>"
    s.append('''<h2 id="s5"><span class="n">1.5</span>The problem</h2>
<div class="prose"><p>I wrote the problem statement from everything above and went over it with the director until she approved it:</p></div>
<blockquote class="quote"><p>The management of Al-Shifa Center follows eight branches and about fifty circles remotely, but information about students, their attendance and memorization is written in paper notebooks and WhatsApp groups, and reaches management once a month in different formats through the supervisors, with no unified record or shared definitions. This affects management's ability to know its correct numbers and follow attendance and memorization, and turns donor reports into hours of work. A successful solution makes the key numbers available to management at any time from a single source, without adding to the supervisors' and teachers' work, and despite weak internet and power.</p>
<footer>The problem statement as the director approved it on 4 December 2026 (translated from Arabic). The center has six branches today.</footer></blockquote>
<div class="prose"><p>The core of the problem is not missing data. Teachers write things down, and supervisors send them every month. The problem is that what gets written never becomes a number management can trust.</p>
<p>When I lined up the causes, each one led to the next:</p></div>
''' + fig(chain, "Figure 1-4", "The cause-and-effect chain. I start the solution at the first link: one source for the data."))

    IN, PART, VIS = B("done","In"), B("part","Partial"), B("vision","Vision")
    s.append('''<h2 id="s6"><span class="n">1.6</span>Gap analysis</h2>
<div class="prose"><p>I compared what happens today with what management needs, area by area, then ranked the gaps by priority. The last column shows whether the gap made it into version 1.</p></div>
''' + table(["Area","Today","Needed","Priority","Version 1"], [
        ["Data","Paper, photos and chats","One source","Critical",IN],
        ["Students","Names on paper sheets","A record per student with a unique ID","Critical",IN],
        ["Student transfer","The name moves, the history is lost","A record that follows the student","Critical",IN],
        ["Attendance","An absence count at month end","A record that separates excused absence and can be analyzed","Critical",IN],
        ["Memorization and review","Free text","One format: unit, from, to","Critical",IN],
        ["Reports","Compiled by hand every month","Generated from the data","Critical",IN],
        ["Permissions","No control over who sees what","Each user sees their own scope","Critical",IN],
        ["Lost connection","What was entered is lost","Nothing is lost","Critical",IN],
        ["Completing the Quran","Tracked separately, outside any record","A documented completion cycle","Critical",PART + "<small>“Completed” status only</small>"],
        ["Assessment","A grade on the monthly sheet","Assessment history over time","Important",PART + "<small>Weekly grade</small>"],
        ["Notifications","Messages sent by hand","Alerts for important events","Important",IN],
        ["Supervisor performance","Personal impressions","Computed indicators","Important",PART + "<small>Who uploaded and who didn't</small>"],
        ["Documents","Photos on WhatsApp","An organized archive","Important",VIS],
        ["Salaries","A lump sum handed out with no record","A clear financial record","Important",VIS],
    ]) + '''<div class="prose"><p>The analysis showed these gaps are not independent. Five root causes tie them together: no central source of data, data that doesn't connect, a lot of manual work, nothing being measured, and reports compiled after the work instead of coming out of it.</p></div>''')

    s.append('''<h2 id="s7"><span class="n">1.7</span>Stakeholders and constraints</h2>
''' + table(["Stakeholder","Relation to the system","Uses version 1","What they need"], [
        ["Director","Decides and approves",B("done","Yes"),"The center's numbers at any time without asking, and approving the monthly report"],
        ["System admin","Setup and operations; that's me",B("done","Yes"),"Setting up branches, accounts and the first rosters, with a system one person can run"],
        ["Branch supervisors","Carry the circles' work to management",B("done","Yes"),"Fast entry that doesn't add to their work and works on weak internet"],
        ["Teachers","Write attendance and memorization",B("part","No") + "<small>Became users in version 2</small>","Their work stays the same at the start"],
        ["Finance officer","Salaries and expenses",B("vision","No"),"Outside version 1"],
        ["Advanced memorizers supervision","Students close to completion",B("vision","No"),"Outside version 1"],
        ["Students and families","Owners of the data",B("vision","No"),"Their data protected, especially girls' and mothers' data"],
        ["Donors","Receive a report outside the system",B("vision","No"),"Aggregated numbers, no family names and no faces"],
    ]) + '''<h3>Constraints</h3>
<div class="prose"><p>These constraints drove every decision that came after, more than the data volume did:</p></div>
''' + table(["Constraint","What I found","What it required"], [
        ["Internet and power","Internet is very weak at the management and most branches, and power cuts out","Entry works offline for up to 7 days and syncs without duplicates"],
        ["Data cost","Mobile data bundles worry the supervisors","Uploading a circle's week stays within a few hundred kilobytes"],
        ["Devices","Supervisors use their own Android phones","A web app that works on the phone, and a browser for management"],
        ["Skills","Nobody is comfortable with a computer today","A supervisor learns it in one session of at most two hours; entry is picking, not typing"],
        ["Time","A supervisor has less than one to two hours a week","A circle of 20 students in 3 minutes or less"],
        ["Cost","The center's budget is small","Setup under $500, running costs $20–50 a month"],
        ["Operations","One technical person, me","As few moving parts as possible"],
    ]))

    ins = ["Branches, circles, teachers and students, with a unique ID per student","Uploading the current student rosters","A weekly report per circle, from the app or Excel","Working on weak internet","A notification to management on every upload","A dashboard of numbers per branch","Dropout alerts, and moving a student with their record","The monthly report derived from the weeks, with approval","A donor report on request"]
    outs = [("Teacher accounts", B("part","Added in version 2")),("Salaries, expenses and custody",""),("Aid and orphan sponsorship",""),("Mothers' programs, training, clothing, mosques",""),("Completion cycle and advanced memorizers",""),("Documents and a photo and video library",""),("Parent accounts and family data",""),("Distance learning and updating the center's website","")]
    scope = ('<div class="scope"><div class="in"><h4><svg class="icon"><use href="#i-check"/></svg>In version 1</h4><ul>'
             + "".join(f"<li>{x}</li>" for x in ins) + '</ul></div><div class="out"><h4><svg class="icon"><use href="#i-map"/></svg>In the vision, outside version 1</h4><ul>'
             + "".join(f"<li><span>{x}</span>{b}</li>" for x, b in outs) + "</ul></div></div>")
    s.append('''<h2 id="s8"><span class="n">1.8</span>Target state and version 1 scope</h2>
<div class="prose">
<p>First I drew the full picture the center could reach: every branch, circle, teacher and student in one place, together with attendance, memorization, assessment, completion, courses, reports, documents, salaries and performance indicators, with the director following all of it remotely. I wrote it up in the center's full vision document.</p>
<p>Then I asked myself: what is the smallest part of this that solves the director's first problem? The answer was attendance, memorization and review, from the circle to management, in a weekly report that the monthly report is derived from.</p>
</div>
''' + fig(scope, "Figure 1-5", "The full vision versus what I cut out of it for version 1, as the director set it on 4 December 2026.") + '''
<div class="prose">
<p>Two more decisions came out of this phase:</p>
<ul>
  <li><strong>Teachers' work doesn't change in version 1.</strong> Their notebook stays as it is, and the supervisor copies from it.</li>
  <li><strong>I start with the Anaqib branch alone.</strong> To roll out further, its supervisor must upload four weeks on time, the monthly report must be approved with no manual compiling, and the student count in the system must match the count in the branch. Later, each branch's go-live became the director's call, set and changed whenever she wants; I explain that in chapter 2.</li>
</ul>
</div>''')

    s.append('''<h2 id="s9"><span class="n">1.9</span>What moved into requirements</h2>
<div class="prose"><p>I came out of those four days with five things, and all of them went into the version 1 requirements document:</p></div>
''' + table(["What I came out with","Where it went"], [
        ["The approved problem statement","Section 1 of the version 1 document"],
        ["Four goals, each with a measure (G-1 to G-4)","Chapter 2: goals and success measures"],
        ["The constraints","Non-functional requirements, then the architecturally significant requirements"],
        ["The paper report's columns and their problems","The weekly record's fields, and one format for memorization and review"],
        ["Scope boundaries and the pilot plan","Scope and pilot plan in the document"],
    ]) + '''<div class="prose"><p>A few questions were left, and I settled them with the director in a clarification round on 5 December, among them when the week starts, the direction of memorization, and locking a week once it is uploaded. They open chapter 2.</p></div>''')

    s.append('''''' + pager(EN, 1, 'Home', '2 · Requirements analysis') + '''
<footer class="foot">
  <span>Sources (Arabic): <a href="../../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx">version 1 requirements</a> · <a href="../../00-sources/README.md">source inventory</a> · <a href="../../02-requirements/requirements-analysis.md">requirements analysis</a></span>
</footer>''')
    return "\n\n".join(s)

for L, fn, src, out in [(AR, ar_body, ROOT + "index.html", ROOT + WRITTEN[1]),
                        (EN, en_body, ROOT + "en/index.html", ROOT + "en/" + WRITTEN[1])]:
    write(out, page(L, 1, fn(), sprite(src)))
