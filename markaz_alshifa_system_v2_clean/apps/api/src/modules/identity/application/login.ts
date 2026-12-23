// الدخول (وحدة الهوية): التحقق من الاسم وكلمة المرور، ثم جلسة جديدة وسطر في سجل العمليات.
import type { Db } from "../../../shared/db/db";
import { one } from "../../../shared/db/db";
import { ApiError, badRequest } from "../../../shared/http";
import { verifyPassword } from "../infrastructure/password";
import { assertNotLocked, recordFailure } from "./login-throttle";
import { createSession, loadUser } from "./sessions";

/** بصمة وهمية: نتحقق دائماً حتى لا يكشف زمن الاستجابة وجود الحساب. */
const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/** ip: عنوان الطالب كما يمرره الخادم الأمامي (Vercel)، أو null محلياً. */
export async function login(db: Db, body: Record<string, unknown>, ip: string | null = null) {
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) throw badRequest("أدخل اسم المستخدم وكلمة المرور.");

  const row = await one<{ id: number; password_hash: string; temp_expired: boolean }>(
    db,
    `select id, password_hash,
            (must_change_password and temporary_password_expires_at is not null
              and temporary_password_expires_at < now()) as temp_expired
       from users where username = $1 and is_active`,
    [username],
  );
  await assertNotLocked(db, username, row?.id ?? null, ip);
  const valid = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !valid) {
    await recordFailure(db, username, row?.id ?? null, ip);
    throw new ApiError(401, "UNAUTHENTICATED", "اسم المستخدم أو كلمة المرور غير صحيحة.");
  }
  // الكلمة المؤقتة صالحة 7 أيام (users.ts). يُكشف انتهاؤها لمن يعرفها فقط، بعد صحتها.
  if (row.temp_expired) {
    throw new ApiError(401, "UNAUTHENTICATED", "انتهت صلاحية كلمة المرور المؤقتة. اطلب كلمة جديدة من مسؤول النظام.");
  }
  const token = await createSession(db, row.id);
  await db.query(
    "insert into audit_log (user_id, action, entity, entity_id) values ($1, 'login', 'user', $2)",
    [row.id, String(row.id)],
  );
  return { token, user: await loadUser(db, row.id) };
}
