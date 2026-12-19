// ما يملكه مستخدم: دوره (من جدول roles)، وإذنه الفعلي، ونطاق فروعه. يُحسب عند كل طلب من الجلسة،
// فسحب إذن أو منحه يسري في الطلب التالي دون خروج ولا دخول.
import { effectivePermissions, isPermission, type DataScope, type Permission, type PermissionOverride, type Workspace } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";

export interface Access {
  roleLabel: string;
  workspace: Workspace;
  scope: DataScope;
  permissions: Permission[];
  /** null = كل الفروع */
  branchIds: number[] | null;
  /** null = كل الحلقات؛ للأدوار المقيدة بحلقات محددة */
  circleIds: number[] | null;
}

export async function loadAccess(q: Queryable, userId: number, role: string): Promise<Access> {
  const [roleRow, rolePerms, overrides] = await Promise.all([
    q.query<{ label: string; workspace: Workspace; scope: DataScope }>("select label, workspace, scope from roles where code = $1", [role]),
    q.query<{ permission: string }>("select permission from role_permissions where role = $1", [role]),
    loadOverrides(q, userId),
  ]);
  const r = roleRow[0];
  if (!r) throw new Error(`دور غير معرّف: ${role}`);
  const branchIds = r.scope === "assigned"
    ? await assignedBranches(q, userId)
    : r.scope === "circles"
      ? await assignedCircleBranches(q, userId)
      : null;
  const circleIds = r.scope === "circles" ? await assignedCircles(q, userId) : null;
  return {
    roleLabel: r.label, workspace: r.workspace, scope: r.scope,
    permissions: effectivePermissions(rolePerms.map((p) => p.permission), overrides),
    branchIds,
    circleIds,
  };
}

export async function loadOverrides(q: Queryable, userId: number): Promise<PermissionOverride[]> {
  const rows = await q.query<{ permission: string; effect: "grant" | "revoke" }>(
    "select permission, effect from user_permissions where user_id = $1 order by permission", [userId]);
  // إذن حُذف من الشيفرة يبقى صفه في القاعدة ولا يمنح شيئاً
  return rows.filter((r): r is PermissionOverride => isPermission(r.permission));
}

export async function assignedBranches(q: Queryable, userId: number): Promise<number[]> {
  return (await q.query<{ branch_id: number }>(
    "select branch_id from user_branches where user_id = $1 order by branch_id", [userId])).map((r) => r.branch_id);
}

export async function assignedCircles(q: Queryable, userId: number): Promise<number[]> {
  return (await q.query<{ circle_id: number }>(
    "select circle_id from user_circles where user_id = $1 order by circle_id",
    [userId])).map((r) => r.circle_id);
}

export async function assignedCircleBranches(q: Queryable, userId: number): Promise<number[]> {
  return (await q.query<{ branch_id: number }>(
    `select distinct c.branch_id
       from user_circles uc join circles c on c.id = uc.circle_id
      where uc.user_id = $1 order by c.branch_id`,
    [userId])).map((r) => r.branch_id);
}

/**
 * من يملك إذناً، ومن في نطاقه الفرع إن حُدد (أصحاب «كل الفروع» دائماً فيه). للإشعارات ولفحوص مثل «للفرع مشرف؟».
 * يحل محل managerIds()/supervisorIds() اللتين كانتا تسألان عن الدور بالاسم.
 */
export async function holders(q: Queryable, permission: Permission, branchId?: number): Promise<number[]> {
  return (await q.query<{ id: number }>(
    `select u.id from users u join roles r on r.code = u.role
      where u.is_active
        and ((exists (select 1 from role_permissions rp where rp.role = u.role and rp.permission = $1)
              and not exists (select 1 from user_permissions up where up.user_id = u.id and up.permission = $1 and up.effect = 'revoke'))
             or exists (select 1 from user_permissions up where up.user_id = u.id and up.permission = $1 and up.effect = 'grant'))
        and ($2::smallint is null or r.scope = 'all'
             or exists (select 1 from user_branches ub where ub.user_id = u.id and ub.branch_id = $2))
      order by u.id`,
    [permission, branchId ?? null])).map((r) => r.id);
}
