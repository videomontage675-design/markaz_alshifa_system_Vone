// إدارة الصلاحيات (سيناريو 2 و3): كل ما فيها بيانات تُعدَّل من الواجهة، ولا يحتاج تعديل شيفرة ولا نشراً.
//   - منح إذن لمستخدم أو سحبه منه (user_permissions).
//   - دور جديد بأذوناته ونطاقه ومساحة عمله (roles، role_permissions).
//   - إسناد الفروع لأي دور نطاقه «مسندة» (user_branches)، مع قاعدة «واحد للفرع» حين يطلبها الدور.
import {
  WORKSPACES, isPermission, type DataScope, type Permission, type PermissionOverride, type RoleDTO, type SessionUser,
} from "@alshifa/domain";
import { one, type Db, type Queryable } from "../../../shared/db/db";
import { badRequest, conflict, notFound, oneOf, str } from "../../../shared/http";
import { authorize } from "./authorize";

const audit = (q: Queryable, user: SessionUser, action: string, entity: string, id: unknown, details: unknown) => q.query(
  "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, $2, $3, $4, $5)",
  [user.id, action, entity, String(id), JSON.stringify(details)]);

// ─── الأدوار ────────────────────────────────────────────────────
export async function listRoles(q: Queryable): Promise<RoleDTO[]> {
  const rows = await q.query<{ code: string; label: string; workspace: RoleDTO["workspace"]; scope: DataScope; one_per_branch: boolean; permissions: string[]; accounts: number }>(
    `select r.code, r.label, r.workspace, r.scope, r.one_per_branch,
            coalesce(array_agg(rp.permission order by rp.permission) filter (where rp.permission is not null), '{}') as permissions,
            (select count(*)::int from users u where u.role = r.code and u.is_active) as accounts
       from roles r left join role_permissions rp on rp.role = r.code
      group by r.code order by r.is_system desc, r.code`);
  return rows.map((r) => ({
    code: r.code, label: r.label, workspace: r.workspace, scope: r.scope, onePerBranch: r.one_per_branch,
    permissions: r.permissions.filter(isPermission), accounts: r.accounts,
  }));
}

export const roleOf = (q: Queryable, code: string) => one<{ code: string; label: string; scope: DataScope; one_per_branch: boolean }>(
  q, "select code, label, scope, one_per_branch from roles where code = $1", [code]);

const permissionList = (v: unknown): Permission[] => {
  if (!Array.isArray(v)) throw badRequest("قائمة الأذونات غير صالحة.");
  return [...new Set(v.map((p) => (isPermission(p) ? p : (() => { throw badRequest(`إذن غير معروف: ${String(p)}`); })())))];
};

/** إنشاء دور أو تعديل أذوناته واسمه. نطاق الدور ومساحته لا يتغيران بعد إنشائه: حسابات قائمة تعتمد عليهما. */
export async function saveRole(db: Db, user: SessionUser, code: string, b: Record<string, unknown>): Promise<RoleDTO> {
  authorize(user, "access.manage");
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(code)) throw badRequest("رمز الدور بحروف لاتينية صغيرة وأرقام.");
  const label = str(b.label, "اسم الدور", 40);
  const permissions = permissionList(b.permissions);
  await db.tx(async (q) => {
    const cur = await roleOf(q, code);
    // «دور جديد» لا يكتب فوق دور قائم بالرمز نفسه
    if (cur && b.create === true) throw conflict(`يوجد دور بالرمز ${code}: ${cur.label}.`);
    if (!cur) {
      const workspace = oneOf(b.workspace, WORKSPACES, "مساحة العمل");
      const scope = oneOf(b.scope, ["all", "assigned", "circles"] as const, "نطاق الدور");
      const onePerBranch = b.onePerBranch === true;
      if (onePerBranch && scope !== "assigned") throw badRequest("«واحد للفرع» لدور مقيد بفروع فقط.");
      await q.query("insert into roles (code, label, workspace, scope, one_per_branch) values ($1, $2, $3, $4, $5)",
        [code, label, workspace, scope, onePerBranch]);
    } else {
      await q.query("update roles set label = $2 where code = $1", [code, label]);
    }
    await q.query("delete from role_permissions where role = $1", [code]);
    await q.query("insert into role_permissions (role, permission) select $1, unnest($2::text[])", [code, permissions]);
    // لا يبقى المركز دون من يدير الصلاحيات
    if (!(await one(q, `select 1 from role_permissions rp join users u on u.role = rp.role
                         where rp.permission = 'access.manage' and u.is_active limit 1`))) {
      throw conflict("لا يبقى المركز دون حساب يدير الصلاحيات.");
    }
    await audit(q, user, cur ? "role_update" : "role_add", "role", code, { label, permissions });
  }).catch((e) => {
    if ((e as { code?: string }).code === "23505") throw conflict("يوجد دور بهذا الاسم.");
    throw e;
  });
  return (await listRoles(db)).find((r) => r.code === code)!;
}

// ─── استثناءات المستخدم ──────────────────────────────────────────
/** يستبدل ما مُنح للمستخدم أو سُحب منه زيادة على دوره. */
export async function setOverrides(db: Db, user: SessionUser, userId: number, b: unknown): Promise<PermissionOverride[]> {
  authorize(user, "access.manage");
  if (!Array.isArray(b)) throw badRequest("قائمة الاستثناءات غير صالحة.");
  const list = b.map((o: Record<string, unknown>): PermissionOverride => {
    if (!isPermission(o?.permission)) throw badRequest(`إذن غير معروف: ${String(o?.permission)}`);
    return { permission: o.permission, effect: oneOf(o.effect, ["grant", "revoke"] as const, "نوع الاستثناء") };
  });
  if (new Set(list.map((o) => o.permission)).size !== list.length) throw badRequest("الإذن الواحد يُذكر مرة واحدة.");
  if (userId === user.id && list.some((o) => o.permission === "access.manage" && o.effect === "revoke")) {
    throw badRequest("لا تسحب من حسابك إذن إدارة الصلاحيات.");
  }
  await db.tx(async (q) => {
    if (!(await one(q, "select 1 from users where id = $1", [userId]))) throw notFound("الحساب غير موجود.");
    await q.query("delete from user_permissions where user_id = $1", [userId]);
    for (const o of list) {
      await q.query("insert into user_permissions (user_id, permission, effect, granted_by) values ($1, $2, $3, $4)",
        [userId, o.permission, o.effect, user.id]);
    }
    await audit(q, user, "permissions_update", "user", userId, list);
  });
  return list;
}

// ─── نطاق الفروع ─────────────────────────────────────────────────
/**
 * يسند فروعاً لمستخدم داخل معاملة وحدة الهوية. الدور بنطاق «كل الفروع» لا تُسند إليه فروع.
 * ودور «واحد للفرع» (المشرف) لا يأخذ فرعاً له صاحب من الدور نفسه: لا يُنقل الفرع بصمت.
 */
export async function assignBranches(q: Queryable, userId: number, role: string, branchIds: number[]): Promise<void> {
  const r = await roleOf(q, role);
  if (!r) throw badRequest("الدور غير معروف.");
  if (r.scope !== "assigned" && branchIds.length) throw badRequest(`الفروع لا تُربط بدور ${r.label}: نطاقه كل الفروع.`);
  if (r.one_per_branch && branchIds.length) {
    const taken = await one<{ branch: string; holder: string }>(
      q, `select b.name as branch, u.display_name as holder from user_branches ub
            join branches b on b.id = ub.branch_id join users u on u.id = ub.user_id
           where ub.branch_id = any($1::smallint[]) and ub.user_id <> $2 and u.role = $3 order by b.id limit 1`, [branchIds, userId, role]);
    if (taken) throw conflict(`فرع ${taken.branch} له ${r.label}: ${taken.holder}. أزل الفرع من حسابه أولاً.`);
  }
  await q.query("delete from user_branches where user_id = $1", [userId]);
  if (branchIds.length) await q.query("insert into user_branches (user_id, branch_id) select $1, unnest($2::smallint[])", [userId, branchIds]);
}

/** يسند حلقاتاً لدور نطاقه الحلقات، ويمنع إسقاطه في نطاق فرع أو حساب آخر. */
export async function assignCircles(q: Queryable, userId: number, role: string, circleIds: number[]): Promise<void> {
  const r = await roleOf(q, role);
  if (!r) throw badRequest("الدور غير معروف.");
  if (r.scope !== "circles" && circleIds.length) {
    throw badRequest(`الحلقات لا تُربط بدور ${r.label}: نطاقه ليس الحلقات المسندة.`);
  }
  if (r.scope === "circles" && circleIds.length) {
    const invalid = await one<{ id: number }>(
      q,
      "select c.id from circles c where c.status = 'inactive' and c.id = any($1::int[]) limit 1",
      [circleIds],
    );
    if (invalid) throw badRequest("لا تُسند حلقة موقوفة إلى معلم.");
  }
  await q.query("delete from user_circles where user_id = $1", [userId]);
  if (circleIds.length) {
    await q.query("insert into user_circles (user_id, circle_id) select $1, unnest($2::int[])", [userId, circleIds]);
  }
}
