# نظام متابعة الحلقات: الشيفرة

هذا المجلد هو النظام نفسه (الإصدار الثاني). الوصف الكامل للمشروع، والتشغيل، والإعداد، والنشر في [README الجذر](../README.md) (بالإنجليزية).

## التشغيل محلياً

يحتاج Node 20 أو أحدث. القاعدة المحلية PGlite، دون أي حساب.

```bash
npm install
npm test               # اختبارات القواعد والخادم ومنطق الشاشات
npm run db:seed        # بيانات وهمية في apps/api/.data
npm run dev:api        # الخادم على http://localhost:8787
npm run dev:web        # الواجهة على http://localhost:5173
```

كلمة مرور الحسابات الوهمية محلياً `demo-1234`: `manager`، `admin`، `sup.anaqib`، `teacher.demo`، وبقية المشرفين.

**تنبيه:** إن وُجد `DATABASE_URL` في `apps/api/.env` اتصل الخادم والبذر بتلك القاعدة. للعمل محلياً: `SKIP_ENV_FILE=1`.

## الهيكل

| المكان | المحتوى |
|---|---|
| `packages/domain/` | قواعد المجال المشتركة واختباراتها |
| `apps/api/` | الخادم (Node + Hono): `src/main` و`src/modules/<وحدة>` و`src/shared`، والاختبارات في `test/` |
| `apps/web/` | واجهة PWA عربية RTL تعمل دون اتصال |
| `db/migrations/` | ترحيلات SQL مرقّمة |
| `e2e/` | اختبارات الشاشات لكل دور (Playwright) |
| `docs/` | نظام التصميم، وأبحاث الواجهات، وتصاميم الشاشات، والقصص، وADR-0017 |

## قبل طلب الدمج

```bash
npm run typecheck && npm test && npm run build
```

وإن كان فيه ترحيل: نسخة احتياطية، ثم تجربة الاسترجاع، ثم `npm run db:migrate` على قاعدة الإنتاج، ثم الدمج. Vercel لا يطبّق الترحيلات.
