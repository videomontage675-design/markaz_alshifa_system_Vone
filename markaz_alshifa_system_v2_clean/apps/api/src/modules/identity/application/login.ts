// الدخول (وحدة الهوية): التحقق من الاسم وكلمة المرور، ثم جلسة جديدة وسطر في سجل العمليات.
import type { Db } from "../../../shared/db/db";
import { one } from "../../../shared/db/db";
import { ApiError, badRequest } from "../../../shared/http";
import { verifyPassword } from "../infrastructure/password";
import { createSession, loadUser } from "./sessions";

/** بصمة وهمية: نتحقق دائماً حتى لا يكشف زمن الاستجابة وجود الحساب. */
const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export async function login(db: Db, body: Record<string, unknown>) {
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) throw badRequest("أدخل اسم المستخدم وكلمة المرور.");

  const row = await one<{ id: number; password_hash: string }>(
    db, "select id, password_hash from users where username = $1 and is_active", [username],
  );
  const valid = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !valid) {
    throw new ApiError(401, "UNAUTHENTICATED", "اسم المستخدم أو كلمة المرور غير صحيحة.");
  }
  const token = await createSession(db, row.id);
  await db.query(
    "insert into audit_log (user_id, action, entity, entity_id) values ($1, 'login', 'user', $2)",
    [row.id, String(row.id)],
  );
  return { token, user: await loadUser(db, row.id) };
}
