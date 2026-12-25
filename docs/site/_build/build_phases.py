"""Builds the timeline + phase panels in docs/site/index.html (ar) and docs/site/en/index.html (en)."""
import re, os
# جذر المستودع: ثلاثة مستويات فوق docs/site/_build/
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))).replace("\\", "/")

# link targets relative to docs/site/ ; the en page gets "../" in front
L = {
 "docx": "../00-sources/1.3-وثيقة-متطلبات-الإصدار-الأول.docx",
 "ra": "../02-requirements/requirements-analysis.md",
 "us": "../02-requirements/user-stories.md",
 "rs": "../02-requirements/role-story-scenarios.md",
 "adr": "../03-design/ADR/README.md",
 "hld": "../03-design/HLD/",
 "lld": "../03-design/LLD/02-data-model.md",
 "ds": "../03-design/ux/design-system.md",
 "scr": "../03-design/screens/",
 "code": "../../markaz_alshifa_system_v2_clean/README.md",
 "mig": "../../markaz_alshifa_system_v2_clean/db/migrations/",
 "rr": "../04-implementation/02-restructure-report.md",
 "th": "../04-implementation/03-teacher-role-handoff.md",
 "tests": "../../markaz_alshifa_system_v2_clean/apps/api/test/",
 "e2e": "../../markaz_alshifa_system_v2_clean/e2e/",
 "ci": "../../.github/workflows/ci.yml",
 "uvs": "../05-testing/user-verification-session.md",
 "sw": "../06-operations/database-switch/README.md",
 "sec": "../03-design/HLD/07-cross-cutting-security.md",
 "src": "../00-sources/README.md",
}

PH = [
 dict(
  ar=dict(name="الاستكشاف", time="1 – 4 ديسمبر", what="استبيانات وجولتا تحقق مع المديرة والمشرفين",
   title="1. الاستكشاف وفهم السياق",
   summary="بدأتُ من سؤال واحد: كيف تصل معلومة الحلقة إلى المديرة اليوم؟ أرسلتُ استبياناً للمديرة وآخر للمشرفين، ثم راجعتُ الإجابات معها في جولتي تحقق.",
   done=["تتبعتُ رحلة التقرير من دفتر المعلم إلى واتساب المديرة.",
         "حللتُ أعمدة التقرير الورقي ومشكلاته: لا رقم للطالب، والحفظ نص حر يكتبه كل معلم بطريقته، والغياب لا يفرّق العذر.",
         "صغتُ بيان المشكلة، واعتمدته المديرة."],
   ins=["استبيان المديرة (1 ديسمبر)", "استبيانات ثلاثة من مشرفي الفروع (1 – 2 ديسمبر)", "استمارة بيانات المركز من أحد المشرفين (1 ديسمبر)", "التقرير الشهري الورقي لإحدى الحلقات"],
   outs=[("بيان المشكلة المعتمد", None), ("وصف الوضع الحالي ومشكلاته", None), ("القيود: ضعف الإنترنت والكهرباء، والكلفة، ومسؤول تقني واحد", None), ("جرد المصادر", "src")]),
  en=dict(name="Discovery", time="1–4 Dec", what="Questionnaires and two verification rounds with the director and supervisors",
   title="1. Discovery and context",
   summary="I started from one question: how does news from a circle reach the director today? I sent one questionnaire to the director and another to the supervisors, then went through the answers with her in two verification rounds.",
   done=["I traced the report's journey from the teacher's notebook to the director's WhatsApp.",
         "I studied the columns of the paper report and what was wrong with them: no student ID, memorization written as free text in each teacher's own way, and absences with no line between excused and unexcused.",
         "I wrote the problem statement, and the director approved it."],
   ins=["The director's questionnaire (1 Dec)", "Questionnaires from three branch supervisors (1–2 Dec)", "A center data form from one supervisor (1 Dec)", "A circle's paper monthly report"],
   outs=[("The approved problem statement", None), ("How things work today, and what breaks", None), ("Constraints: weak internet and power, cost, one technical person", None), ("Source inventory (Arabic)", "src")])),
 dict(
  ar=dict(name="المتطلبات", time="4 – 5 ديسمبر", what="وثيقة الإصدار الأول وتحليلها",
   title="2. تحليل المتطلبات",
   summary="حوّلتُ ردود المديرة والمشرفين إلى وثيقة متطلبات الإصدار الأول. مرّت بمسودة 0.2، ثم اعتمدتها المديرة بالإصدار 1.0 في 4 ديسمبر، وحللتُها في اليوم التالي لأستخرج ما يؤثر في المعمارية.",
   done=["أربعة أهداف، لكل منها مقياس نجاح.",
         "13 قصة مستخدم، لكل منها معايير قبول.",
         "12 قراراً من المديرة، منها أن يصبح تقرير الحلقة أسبوعياً ويُستنبط الشهري منه.",
         "المتطلبات المعمارية المهمة (ASR) والأسئلة التي بقيت مفتوحة."],
   ins=["مخرجات الاستكشاف", "ردود المديرة في جولتي التحقق"],
   outs=[("وثيقة متطلبات الإصدار الأول", "docx"), ("تحليل المتطلبات", "ra"), ("قصص المستخدمين", "us"), ("سيناريوهات كل دور", "rs")]),
  en=dict(name="Requirements", time="4–5 Dec", what="The version 1 requirements and their analysis",
   title="2. Requirements analysis",
   summary="I turned the director's and supervisors' answers into the version 1 requirements document. It went through a 0.2 draft, the director approved version 1.0 on 4 December, and the next day I analysed it to pull out what shapes the architecture.",
   done=["Four goals, each with a measure of success.",
         "13 user stories, each with acceptance criteria.",
         "12 decisions by the director, among them that the circle report becomes weekly and the monthly one is derived from it.",
         "The architecturally significant requirements (ASRs) and the questions still open."],
   ins=["What discovery produced", "The director's answers in the verification rounds"],
   outs=[("Version 1 requirements (Word, Arabic)", "docx"), ("Requirements analysis (Arabic)", "ra"), ("User stories (Arabic)", "us"), ("Scenarios per role (Arabic)", "rs")])),
 dict(
  ar=dict(name="التصميم", time="من 5 ديسمبر", what="القرارات، والمخططات، وتصاميم الشاشات",
   title="3. التصميم المعماري",
   summary="كتبتُ القرارات المعمارية قبل أي سطر شيفرة، كل قرار بسياقه والبدائل التي قيّمتها. ثم صممتُ البيانات والواجهات، واخترتُ تصميم كل شاشة أعدتُ بناءها من بين أربعة أشكال.",
   done=["تطبيق متكامل معياري (Modular Monolith)، وتطبيق ويب تقدمي (PWA) واحد لكل الأدوار.",
         "PostgreSQL على Supabase، والمتصفح لا يتصل إلا بالخادم.",
         "العمل دون اتصال بطابور إرسال ومفتاح يمنع التكرار.",
         "حدود الوحدات وملكية الجداول (ADR-0016)، ثم نقاط التوسع (ADR-0017)."],
   ins=["المتطلبات والمتطلبات المعمارية المهمة", "قيود الكلفة والاتصال والأجهزة"],
   outs=[("سجل القرارات: 13 قراراً", "adr"), ("مخططات HLD", "hld"), ("نموذج البيانات ومخططاته", "lld"), ("نظام التصميم", "ds"), ("تصاميم الشاشات", "scr")]),
  en=dict(name="Design", time="From 5 Dec", what="Decisions, diagrams and screen designs",
   title="3. System design",
   summary="I wrote the architecture decisions before any code, each with its context and the alternatives I weighed. Then I designed the data and the interface, and for every screen I rebuilt I picked the design from four layouts.",
   done=["A modular monolith, and one progressive web app (PWA) for every role.",
         "PostgreSQL on Supabase, and the browser talks to the server only.",
         "Offline work through an outbox and a key that prevents duplicates.",
         "Module boundaries and table ownership (ADR-0016), then extension points (ADR-0017)."],
   ins=["The requirements and the ASRs", "Limits on cost, connectivity and devices"],
   outs=[("Decision records: 13 ADRs (Arabic)", "adr"), ("HLD diagrams", "hld"), ("Data model and ERDs (Arabic)", "lld"), ("Design system (Arabic)", "ds"), ("Screen designs", "scr")])),
 dict(
  ar=dict(name="التنفيذ", time="5 – 23 ديسمبر", what="من الأساس إلى الإصدار الثاني",
   title="4. التنفيذ",
   summary="بنيتُ النظام على مراحل صغيرة، كل مرحلة في فرع وطلب دمج. بدأتُ بالأساس في 5 ديسمبر، ووصلتُ إلى الإصدار الأول في 13 ديسمبر، ثم أعدتُ هيكلته إلى الإصدار الثاني في 17 ديسمبر ليتسع لما ينتظره المركز.",
   done=["الأساس: القواعد المشتركة، ونموذج البيانات، والخادم، وهيكل التطبيق.",
         "الأسبوع والتقارير، ثم قفل الأسبوع بعد رفعه وطلب التعديل.",
         "الإصدار الثاني: التفويض بالإذن، والأدوار بيانات تُضبط دون تعديل الشيفرة.",
         "دور المعلم اليومي، وشاشات مسؤول النظام، وتقوية الدخول."],
   ins=["القرارات المعمارية", "تصاميم الشاشات المختارة"],
   outs=[("الشيفرة: markaz_alshifa_system_v2_clean", "code"), ("الترحيلات: 18 ترحيلاً", "mig"), ("تقرير إعادة الهيكلة", "rr"), ("تسليم دور المعلم", "th")]),
  en=dict(name="Implementation", time="5–23 Dec", what="From the foundation to version 2",
   title="4. Implementation",
   summary="I built the system in small steps, each step on its own branch and pull request. I laid the foundation on 5 December, reached version 1 on 13 December, then restructured it into version 2 on 17 December so it could take what the center is expected to need.",
   done=["The foundation: shared rules, the data model, the server and the app shell.",
         "Weeks and reports, then locking a week once uploaded, with edit requests.",
         "Version 2: permission-based authorization, and roles as data that change without code.",
         "The daily teacher role, the system admin screens, and hardened sign-in."],
   ins=["The architecture decisions", "The chosen screen designs"],
   outs=[("Code: markaz_alshifa_system_v2_clean", "code"), ("Migrations: 18 of them", "mig"), ("Restructure report (Arabic)", "rr"), ("Teacher role handoff (Arabic)", "th")])),
 dict(
  ar=dict(name="الاختبار", time="مع كل دمج", what="اختبارات القواعد والخادم والشاشات",
   title="5. الاختبار والجودة",
   summary="لا أدمج طلباً قبل أن يمر في CI: فحص الأنواع، واختبارات القواعد والخادم، والبناء، واختبارات الشاشات في متصفح حقيقي.",
   done=["اختبارات القواعد والخادم ومنطق الشاشات (Vitest).",
         "اختبارات الشاشات لكل دور (Playwright).",
         "اختبارات تمنع تجاوز حدود الوحدات، وتمنع فتح القاعدة للعامة.",
         "جلسة تحقق مع مشرفة والمديرة: كتبتُ أسئلتها ومقاييسها، ولم تُعقد بعد."],
   ins=["قواعد المجال", "معايير القبول في القصص"],
   outs=[("اختبارات الخادم", "tests"), ("اختبارات الشاشات", "e2e"), ("سير عمل CI", "ci"), ("خطة جلسة التحقق", "uvs")]),
  en=dict(name="Testing", time="Every merge", what="Tests for the rules, the server and the screens",
   title="5. Testing and quality",
   summary="I merge nothing until it passes CI: type checking, the rule and server tests, the build, and screen tests in a real browser.",
   done=["Tests for the rules, the server and the screen logic (Vitest).",
         "Screen tests for every role (Playwright).",
         "Tests that stop a module crossing its boundary and stop the database opening to the public.",
         "A verification session with a supervisor and the director: I wrote its questions and measures, and it has not taken place yet."],
   ins=["The domain rules", "The stories' acceptance criteria"],
   outs=[("Server tests", "tests"), ("Screen tests", "e2e"), ("CI workflow", "ci"), ("Verification session plan (Arabic)", "uvs")])),
 dict(
  ar=dict(name="التشغيل", time="من 5 ديسمبر", what="الواجهة والخادم والقاعدة على خطط مجانية",
   title="6. النشر والتشغيل",
   summary="نشرتُ النظام منذ الأيام الأولى على خطط مجانية: الواجهة على GitHub Pages، والخادم على Vercel، والقاعدة على Supabase. وكل طلب دمج فيه ترحيل يمر بنسخة احتياطية وتجربة استرجاع قبل أن أرحّل.",
   done=["أغلقتُ وصول العامة إلى القاعدة، وثبّتُ ذلك باختبار.",
         "بدّلتُ النشر إلى الإصدار الثاني بدليل مكتوب خطوة بخطوة.",
         "كتبتُ استراتيجية الأمن والحماية، وأتابع حالة تنفيذ كل ضابط فيها.",
         "بنيتُ صحة النظام وسجل التدقيق لمسؤول النظام."],
   ins=["الشيفرة بعد اجتياز الاختبارات", "قرار الاستضافة (ADR-0015)"],
   outs=[("دليل التبديل إلى الإصدار الثاني", "sw"), ("استراتيجية الأمن والحماية", "sec")]),
  en=dict(name="Operations", time="From 5 Dec", what="GitHub Pages · Vercel · Supabase",
   title="6. Deployment and operations",
   summary="I deployed the system from the first days on free plans: the web app on GitHub Pages, the server on Vercel and the database on Supabase. Every pull request with a migration goes through a backup and a restore test before I migrate.",
   done=["I closed public access to the database and locked that in with a test.",
         "I switched production to version 2 with a written, step-by-step runbook.",
         "I wrote the security and protection strategy, and I track the status of each control in it.",
         "I built system health and an audit log for the system admin."],
   ins=["Code that passed its tests", "The hosting decision (ADR-0015)"],
   outs=[("Switch-to-version-2 runbook (Arabic)", "sw"), ("Security and protection strategy (Arabic)", "sec")])),
]

UI = dict(
 ar=dict(done="ما فعلته", ins="المدخلات", outs="المخرجات", more="الفصل يُكتب", read="اقرأ الفصل", tablist="مراحل المشروع"),
 en=dict(done="What I did", ins="Inputs", outs="Outputs", more="Chapter in progress", read="Read the chapter", tablist="Project stages"),
)

ICONS = '''  <symbol id="i-inbox" viewBox="0 0 24 24"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></symbol>
  <symbol id="i-package" viewBox="0 0 24 24"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/></symbol>
  <symbol id="i-pen" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></symbol>
'''

SCRIPT = '''<script>
/* المراحل تبويبات: الضغط أو الأسهم يختار المرحلة ويعرض لوحتها. */
(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.step'));
  function select(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('open', on);
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(t); });
    t.addEventListener('keydown', function (e) {
      var rtl = document.documentElement.dir === 'rtl', n = tabs.length, next = null;
      if (e.key === 'ArrowRight') next = (i + (rtl ? -1 : 1) + n) % n;
      if (e.key === 'ArrowLeft') next = (i + (rtl ? 1 : -1) + n) % n;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = n - 1;
      if (next !== null) { e.preventDefault(); select(tabs[next], true); }
    });
  });
})();
</script>
'''

def build(lang, prefix):
    u = UI[lang]
    out = [f'<div class="timeline" role="tablist" aria-label="{u["tablist"]}">']
    CHAPTERS = {1: "01-discovery.html", 2: "02-requirements.html", 3: "03-design.html", 4: "04-implementation.html", 5: "05-testing.html", 6: "06-operations.html"}  # الفصول المكتوبة: رقم المرحلة ← الصفحة
    for k, p in enumerate(PH, 1):
        d = p[lang]; first = k == 1
        li = lambda xs: "".join(f"<li>{x}</li>" for x in xs)
        outs = "".join(f'<li><a href="{prefix}{L[key]}">{t}</a></li>' if key else f"<li>{t}</li>" for t, key in d["outs"])
        out.append(f'''  <div class="stage">
    <button class="step" type="button" role="tab" id="t{k}" aria-controls="p{k}" aria-selected="{'true' if first else 'false'}"{'' if first else ' tabindex="-1"'}>
      <span class="dot">{k}</span><b>{d["name"]}</b><time>{d["time"]}</time><span class="what">{d["what"]}</span>
    </button>
    <section class="phase{' open' if first else ''}" id="p{k}" role="tabpanel" aria-labelledby="t{k}">
      <div>
        <h3>{d["title"]}</h3>
        <p>{d["summary"]}</p>
        <ul>{li(d["done"])}</ul>
        {f'<a class="more" href="{CHAPTERS[k]}">{u["read"]} <svg class="icon"><use href="#i-arrow"/></svg></a>' if k in CHAPTERS else f'<span class="more"><svg class="icon"><use href="#i-pen"/></svg> {u["more"]}</span>'}
      </div>
      <aside>
        <h4><svg class="icon"><use href="#i-inbox"/></svg> {u["ins"]}</h4>
        <ul>{li(d["ins"])}</ul>
        <h4><svg class="icon"><use href="#i-package"/></svg> {u["outs"]}</h4>
        <ul>{outs}</ul>
      </aside>
    </section>
  </div>''')
    out.append('</div>')
    return "\n".join(out)

for lang, path, prefix in [("ar", "docs/site/index.html", ""), ("en", "docs/site/en/index.html", "../")]:
    f = f"{ROOT}/{path}"
    s = open(f, encoding="utf-8").read()
    s = re.sub(r'<ol class="timeline">.*?</ol>|<div class="timeline".*?\n</div>(?=\n\n      <h2>)', lambda m: build(lang, prefix), s, count=1, flags=re.S)
    if 'id="i-inbox"' not in s:
        s = s.replace('</svg>\n\n<header', ICONS + '</svg>\n\n<header', 1)
    if "classList.add('js')" not in s:
        s = s.replace('</head>', "<script>document.documentElement.classList.add('js');</script>\n</head>", 1)
    s = re.sub(r'<script>\n/\* المراحل تبويبات.*?</script>\n', '', s, flags=re.S)
    s = s.replace('</body>', SCRIPT + '</body>', 1)
    open(f, "w", encoding="utf-8", newline="").write(s)
    print("built", path)
