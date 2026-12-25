# توثيق نظام متابعة الحلقات

التوثيق مرتّب بمراحل دورة حياة المشروع. كل مجلد يحمل رقم مرحلته.

**موقع التوثيق:** [site/index.html](site/index.html) بالعربية، و[site/en/index.html](site/en/index.html) بالإنجليزية. يُفتح في المتصفح مباشرة دون إنترنت.

| المرحلة | المجلد | المحتوى |
|---|---|---|
| المصادر | [00-sources/](00-sources/) | الوثائق الأصلية كما سُلّمت: وثيقة متطلبات الإصدار الأول (Word) |
| 1. الاستكشاف وفهم السياق | `01-discovery/` | يُكتب في مرحلة التوثيق القادمة |
| 2. تحليل المتطلبات | [02-requirements/](02-requirements/) | [تحليل المتطلبات](02-requirements/requirements-analysis.md)، و[قصص المستخدمين](02-requirements/user-stories.md)، و[سيناريوهات القصص لكل دور](02-requirements/role-story-scenarios.md)، و[مسؤوليات النظام وعملياته](02-requirements/system-responsibilities.md) |
| 3. التصميم | [03-design/](03-design/) | [القرارات ADR](03-design/ADR/README.md)، و[HLD](03-design/HLD/) (المكونات [المقترحة](03-design/HLD/03-components-proposed.md) و[كما بُنيت](03-design/HLD/03-components-as-built.md)، و[هيكلة الوحدات](03-design/HLD/08-modular-monolith.md)، و[الأمن](03-design/HLD/07-cross-cutting-security.md))، و[LLD](03-design/LLD/)، و[الواجهات وتجربة المستخدم](03-design/ux/)، و[تصاميم الشاشات](03-design/screens/)، و[مراجعات المعمارية](03-design/reviews/) |
| 4. التنفيذ | [04-implementation/](04-implementation/) | [تقييم الجاهزية](04-implementation/01-readiness-assessment.md)، و[تقرير إعادة الهيكلة](04-implementation/02-restructure-report.md)، و[تسليم دور المعلم](04-implementation/03-teacher-role-handoff.md) |
| 5. الاختبار والجودة | [05-testing/](05-testing/) | [جلسة التحقق مع المستخدمين](05-testing/user-verification-session.md) |
| 6. النشر والتشغيل | [06-operations/](06-operations/) | [دليل التبديل إلى الإصدار الثاني](06-operations/database-switch/README.md) |
| أصول مشتركة | [_assets/visual-system/](_assets/visual-system/) | [دليل أسلوب المخططات](_assets/visual-system/diagram-style-guide.md)، والخطوط، والرموز، وأداة التصيير |

## اصطلاحات

- **المخططات** تُحفظ بجانب الوثيقة التي تشرحها في مجلد `diagrams/`، مع ملف مصدرها (`.svg` أو `.mmd`) ونسختها المعروضة (`.png`).
- **صور الشاشات** في `03-design/screens/<شاشة>/`: صورة الخيارات `options.png` ومصدرها `options.html`، ولقطات الشاشة المنفذة في `screens/`.
- **لا بيانات حقيقية:** الصور واللقطات من البيانات الوهمية فقط.
- **الوسوم:** [مؤكد] · [مستنتج] · [افتراض] · [قرار مطلوب].
