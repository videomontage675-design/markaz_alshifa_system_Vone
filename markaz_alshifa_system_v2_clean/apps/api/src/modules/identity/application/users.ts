// الحسابات (ADR-0006، ق-01): ينشئها صاحب إذن admin.users. كانت في admin.ts مع الفروع والحلقات (وحدتان في ملف).
// الدور يُتحقق منه من جدول roles، لا من قائمة ثابتة: دور جديد يظهر هنا دون تعديل. وإسناد الفروع قرار وحدة access.
import type { UserDTO } from "@alshifa/domain";
import type { Db, Queryable } from "../../../shared/db/db";
import { one } from "../../../shared/db/db";
import { ApiError, badRequest, conflict, int, notFound, optStr, str } from "../../../shared/http";
import { assignBranches, assignCircles, authorize, loadOverrides, roleOf } from "../../access/index";
import { hashPassword } from "../infrastructure/password";
import type { AuthUser } from "./sessions";
import { revokeOtherSessions } from "./sessions";

const audit = (q: Queryable, user: AuthUser, action: string, id: unknown, details?: unknown) => q.query(
  "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, $2, 'user', $3, $4)",
  [user.id, action, String(id), details === undefined ? null : JSON.stringify(details)]);

export async function listUsers(q: Queryable, user: AuthUser): Promise<UserDTO[]> {
  authorize(user, "admin.users");
  const rows = await q.query<Omit<UserDTO, "overrides">>(
    `select u.id, u.username, u.display_name as "displayName", u.role, r.label as "roleLabel", r.workspace, r.scope,
            u.is_active as "isActive",
            coalesce(array_agg(ub.branch_id order by ub.branch_id) filter (where ub.branch_id is not null), '{}') as "branchIds",
            coalesce(array_agg(uc.circle_id order by uc.circle_id) filter (where uc.circle_id is not null), '{}') as "circleIds"
       from users u join roles r on r.code = u.role
       left join user_branches ub on ub.user_id = u.id
       left join user_circles uc on uc.user_id = u.id
      group by u.id, r.code order by u.id`,
  );
  return Promise.all(rows.map(async (r) => ({ ...r, overrides: await loadOverrides(q, r.id) })));
}

const MIN_PASSWORD = 8;
const unique = async <T>(fn: () => Promise<T>, msg: string): Promise<T> => {
  try {
    return await fn();
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict(msg);
    throw e;
  }
};

export async function saveUser(db: Db, user: AuthUser, id: number | null, b: Record<string, unknown>) {
  authorize(user, "admin.users");
  const password = b.password === undefined || b.password === "" ? null : str(b.password, "كلمة المرور", 100);
  if (password !== null && password.length < MIN_PASSWORD) throw badRequest(`كلمة المرور ${MIN_PASSWORD} أحرف على الأقل.`);
  const branchIds = Array.isArray(b.branchIds) ? b.branchIds.map((x) => int(x, "الفرع", 1)) : null;
  const circleIds = Array.isArray(b.circleIds) ? b.circleIds.map((x) => int(x, "الحلقة", 1)) : null;
  const email = b.email === undefined ? undefined : optStr(b.email, "البريد الإلكتروني", 200);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest("البريد الإلكتروني غير صحيح.");
  const hash = password ? await hashPassword(password) : null;
  return unique(() => db.tx(async (q) => {
    let userId: number;
    let role: string;
    if (id === null) {
      const username = str(b.username, "اسم المستخدم", 40, 3).toLowerCase();
      if (!/^[a-z0-9._-]+$/.test(username)) throw badRequest("اسم المستخدم بحروف لاتينية صغيرة وأرقام فقط.");
      if (!hash) throw badRequest("أدخل كلمة مرور للحساب الجديد.");
      // الدور من جدول roles: دور جديد يُقبل هنا دون تعديل
      const code = b.role;
      const requested = typeof code === "string" ? await roleOf(q, code) : undefined;
      if (!requested) throw badRequest("قيمة غير صحيحة: الدور.");
      role = requested.code;
      const [r] = await q.query<{ id: number }>(
        `insert into users (username, display_name, role, password_hash, email, must_change_password,
                            temporary_password_expires_at)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [username, str(b.displayName, "الاسم الظاهر", 80), role, hash, email ?? null,
         b.mustChangePassword === true, b.mustChangePassword === true ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() : null]);
      userId = r!.id;
      await audit(q, user, "user_add", userId, { username, role });
    } else {
      const cur = await one<{ role: string }>(q, "select role from users where id = $1", [id]);
      if (!cur) throw notFound("الحساب غير موجود.");
      if (id === user.id && b.isActive === false) throw badRequest("لا توقف حسابك الذي تعمل به.");
      userId = id;
      role = cur.role;
      await q.query(
        `update users set display_name = coalesce($2, display_name), is_active = coalesce($3, is_active),
                password_hash = coalesce($4, password_hash), email = case when $6 then $5 else email end where id = $1`,
        [id, b.displayName === undefined ? null : str(b.displayName, "الاسم الظاهر", 80),
         typeof b.isActive === "boolean" ? b.isActive : null, hash, email ?? null, email !== undefined]);
      // كلمة يسلّمها المسؤول لمن نسي كلمته: مؤقتة، يغيّرها صاحبها عند دخوله التالي
      // وإن أُطفئ المفتاح فالكلمة دائمة، ويزول أي إلزام سابق
      if (hash && typeof b.mustChangePassword === "boolean") {
        await q.query("update users set must_change_password = $2, temporary_password_expires_at = $3 where id = $1",
          [id, b.mustChangePassword, b.mustChangePassword ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() : null]);
      }
      // تغيير كلمة المرور أو إيقاف الحساب يُنهي جلساته
      if (hash || b.isActive === false) {
        await q.query("update sessions set revoked_at = now() where user_id = $1 and revoked_at is null", [id]);
      }
      await audit(q, user, "user_update", id, { ...b, password: password ? "(تغيّرت)" : undefined });
    }
    if (branchIds !== null) await assignBranches(q, userId, role, branchIds);
    if (circleIds !== null) await assignCircles(q, userId, role, circleIds);
    return { id: userId };
  }), "اسم المستخدم مستعمل.");
}

export async function changePassword(db: Db, user: AuthUser, b: Record<string, unknown>, currentToken: string): Promise<void> {
  // الكلمة المؤقتة تُغيَّر دائماً، ولو كان التغيير الذاتي معطّلاً
  if (user.passwordChangeEnabled === false && !user.mustChangePassword) {
    throw new ApiError(403, "FORBIDDEN", "تغيير كلمة المرور معطّل حالياً من مسؤول النظام.");
  }
  const password = str(b.password, "كلمة المرور الجديدة", 100);
  if (password.length < MIN_PASSWORD) throw badRequest(`كلمة المرور ${MIN_PASSWORD} أحرف على الأقل.`);
  const hash = await hashPassword(password);
  await db.tx(async (q) => {
    await q.query(
      `update users set password_hash = $2, must_change_password = false,
              password_changed_at = now(), temporary_password_expires_at = null
       where id = $1`,
      [user.id, hash],
    );
    await revokeOtherSessions(q, user.id, currentToken);
    await audit(q, user, "password_change", user.id, { changedBy: "self" });
  });
}

/** البريد الإلكتروني للحسابات: تقرؤه قناة البريد في وحدة الإشعارات، ولا تقرأ جدول users مباشرة. */
export async function emailsOf(q: Queryable, userIds: number[]): Promise<Map<number, string>> {
  const rows = await q.query<{ id: number; email: string }>(
    "select id, email from users where id = any($1::int[]) and email is not null and is_active", [userIds]);
  return new Map(rows.map((r) => [r.id, r.email]));
}
