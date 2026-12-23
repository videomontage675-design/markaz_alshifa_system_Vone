// تحديد محاولات الدخول (HLD/07 §4.2). المحاولات الفاشلة تُكتب في audit_log فتصير سجل الأمان نفسه،
// والعدّ منه: لا جدول جديد، ويعمل على Vercel لأن الحالة في القاعدة لا في ذاكرة الخادم.
// العدّ باسم المستخدم المكتوب لا بالحساب، فيُعامل الاسم غير الموجود كالموجود ولا يُكشف وجوده.
import type { Queryable } from "../../../shared/db/db";
import { ApiError } from "../../../shared/http";

/** خمس محاولات فاشلة خلال عشر دقائق: قفل 15 دقيقة من آخرها. */
export const SHORT = { failures: 5, windowMin: 10, lockMin: 15 } as const;
/** عشر محاولات متتالية (منذ آخر دخول ناجح، خلال يوم): قفل ساعة من آخرها. */
export const LONG = { failures: 10, lockMin: 60 } as const;
/** حد منفصل لعنوان الشبكة: يمنع التخمين على أسماء كثيرة من جهاز واحد. */
export const PER_IP = { failures: 30, windowMin: 10, lockMin: 15 } as const;

const tooMany = (minutes: number) => new ApiError(
  429, "TOO_MANY_REQUESTS", `محاولات دخول كثيرة. حاول بعد ${minutes} دقيقة.`, undefined, { retryAfterMinutes: minutes },
);

/** من سلسلة المحاولات: كم منها في النافذة المنتهية بآخر محاولة، وكم دقيقة مضت على آخرها. */
const WINDOW_STATS = `
  count(*) filter (where at > (select max(at) from f) - make_interval(mins => $W::int))::int as in_window,
  count(*)::int as total,
  extract(epoch from now() - max(at))::float / 60 as last_min`;

type Stats = { in_window: number; total: number; last_min: number | null };

/** يرفض قبل فحص كلمة المرور إن كان الاسم أو العنوان مقفلاً. لا تُسجَّل المحاولة أثناء القفل،
 *  حتى لا يمدّ المهاجم قفل صاحب الحساب إلى ما لا نهاية. */
export async function assertNotLocked(q: Queryable, username: string, userId: number | null, ip: string | null): Promise<void> {
  const [u] = await q.query<Stats>(
    `with last_ok as (
       select max(at) as t from audit_log where action = 'login' and user_id = $2::int
     ), f as (
       select at from audit_log
        where action = 'login_failed' and entity = 'login' and entity_id = $1
          and at > greatest((select t from last_ok), now() - interval '1 day')
     )
     select ${WINDOW_STATS.replace("$W", "$3")} from f`,
    [username, userId, SHORT.windowMin],
  );
  if (u && u.last_min !== null) {
    if (u.total >= LONG.failures && u.last_min < LONG.lockMin) throw tooMany(Math.ceil(LONG.lockMin - u.last_min));
    if (u.in_window >= SHORT.failures && u.last_min < SHORT.lockMin) throw tooMany(Math.ceil(SHORT.lockMin - u.last_min));
  }
  if (!ip) return;
  const [n] = await q.query<Stats>(
    `with f as (
       select at from audit_log
        where action = 'login_failed' and entity = 'login' and details->>'ip' = $1
          and at > now() - make_interval(mins => $2::int + $3::int)
     )
     select ${WINDOW_STATS.replace("$W", "$2")} from f`,
    [ip, PER_IP.windowMin, PER_IP.lockMin],
  );
  if (n && n.last_min !== null && n.in_window >= PER_IP.failures && n.last_min < PER_IP.lockMin) {
    throw tooMany(Math.ceil(PER_IP.lockMin - n.last_min));
  }
}

/** محاولة فاشلة في سجل الأمان (HLD/07 §13.1). لا تُحفظ كلمة المرور المكتوبة أبداً. */
export async function recordFailure(q: Queryable, username: string, userId: number | null, ip: string | null): Promise<void> {
  await q.query(
    "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'login_failed', 'login', $2, $3)",
    [userId, username, ip ? JSON.stringify({ ip }) : null],
  );
}
