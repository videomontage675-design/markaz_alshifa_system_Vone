# مركز الشفاء: نظام متابعة الحلقات

نظام لمتابعة الحضور والحفظ والمراجعة في حلقات تحفيظ القرآن لمركز الشفاء (جبل حبشي، تعز)، في 8 فروع قرى.
الأدوار: مسؤول النظام، المدير، المشرف (أسبوعي)، المعلم (يومي). الواجهة عربية RTL، والبيانات في المستودع وهمية فقط.
الوصف الكامل: `README.md` في الجذر.

## أين نعمل
كل الشيفرة في `markaz_alshifa_system_v2_clean/`. النسخة الأولى `prototype/` حُذفت (23 ديسمبر 2026) وبقيت في سجل git فقط.

## الخريطة (داخل `markaz_alshifa_system_v2_clean/`)
| المكان | المحتوى |
|---|---|
| `packages/domain/src/` | قواعد المجال المشتركة واختباراتها (`*.test.ts`) |
| `apps/api/src/main/` | مدخل الخادم وربط الوحدات (`app.ts`) والإعدادات |
| `apps/api/src/modules/<وحدة>/` | `application/` و`http/routes.ts` و`infrastructure/`. الوحدات: access, daily, identity, insights, monitoring, monthly, notifications, organization, students, weekly |
| `apps/api/src/shared/` | محوّلات القاعدة (pg, PGlite)، ومشغّل الترحيلات، وأدوات Excel |
| `apps/api/test/` | اختبارات الخادم |
| `apps/web/src/pages/` | الشاشات (`admin/`، `announcements/`، `circle/`، `week-entry/`) |
| `apps/web/src/components/` و`lib/` و`styles/` | المكونات، ومنطق الشاشات مع اختباراته، والرموز البصرية |
| `db/migrations/` | ترحيلات SQL مرقّمة (آخرها 0018) |
| `e2e/` | اختبارات الشاشات لكل دور (Playwright) |
| `docs/` | `design-system.md`، و`ux/`، و`design/<شاشة>/` (التصميم المختار)، و`user-stories.md`، و`databaseschemas.md` |

## الأوامر (من `markaz_alshifa_system_v2_clean/`)
```
npm run dev:api        # الخادم على 8787 (PGlite محلية إن كان DATABASE_URL فارغاً)
npm run dev:web        # الواجهة على 5173
npm test               # Vitest كاملاً
npx vitest run <ملف>   # ملف اختبار واحد
npm run typecheck
npm run build
npm run e2e            # Playwright
npm run db:migrate
npm run db:seed        # كلمة مرور الحسابات الوهمية محلياً demo-1234
```
- **شغّل Vitest من PowerShell بمسار `d:\...`.** من Git Bash تفشل كل الاختبارات بسبب حرف القرص الكبير `D:`.
- إن وُجد `DATABASE_URL` في `apps/api/.env` اتصل الخادم والبذر بتلك القاعدة. للعمل محلياً: `SKIP_ENV_FILE=1`.

## قواعد ملزمة
- المتصفح يتصل بالخادم فقط، ولا يتصل بـ Supabase أبداً.
- كل تغيير في الجداول بترحيل جديد، ولا يُعدَّل ترحيل طُبّق. وكل جدول جديد يفعّل RLS.
- **طلب دمج فيه ترحيل:** نسخة احتياطية، ثم تجربة الاسترجاع، ثم `db:migrate` بموافقة المستخدم، ثم الدمج. Vercel لا يرحّل.
- القواعد تُكتب مرة واحدة في `packages/domain`. وكل جدول له وحدة مالكة واحدة (ADR-0016).
- كل مسار جديد يفحص الإذن والنطاق في الخادم، مع اختبار للمسموح والممنوع.
- لا أسرار ولا بيانات حقيقية في المستودع.
- لا دفع إلى main ولا دمج دون إذن المستخدم.
- عناوين الـ commits: «الجزء: ما تغيّر» في حدود 50 حرفاً، والتفاصيل نقاطاً تحتها.

## المراجع (تُقرأ عند الحاجة فقط)
- `architecture/`: التحليل (`00-analysis`)، والتصميم (`HLD`، `LLD`)، والقرارات (`ADR/README.md`)
- `markaz_alshifa_system_v2_clean/docs/ADR-0017-extension-points.md`: الأذونات، والأدوار بيانات، وقنوات الإشعار، ووحدات الموضع
