// وحدة الهيكل (organization): الإعدادات، والحلقة ضمن نطاق المستخدم، والفرع.
import { timeSettingsFrom, type Bootstrap, type BranchDTO } from "@alshifa/domain";
import { one, type Queryable } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { notFound } from "../../../shared/http";
import { authorizeBranch, authorizeCircle } from "../../access/index";

export async function loadSettings(q: Queryable): Promise<Bootstrap["settings"]> {
  const rows = await q.query<{ key: string; value: unknown }>("select key, value from settings");
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    dropout_weeks: Number(s.dropout_weeks ?? 4),
    upload_deadline: (s.upload_deadline as Bootstrap["settings"]["upload_deadline"]) ?? { weekday: 4, time: "20:00" },
    default_direction: (s.default_direction as "forward" | "backward") ?? "backward",
    password_change_enabled: s.password_change_enabled !== false,
    admin_phone: typeof s.admin_phone === "string" && s.admin_phone ? s.admin_phone : null,
    ...timeSettingsFrom(s),
  };
}

export async function passwordChangeEnabled(q: Queryable): Promise<boolean> {
  const setting = await one<{ value: unknown }>(
    q, "select value from settings where key = 'password_change_enabled'",
  );
  return setting?.value !== false;
}

/** جوال مسؤول النظام لشاشة الدخول («نسيت كلمة المرور؟»): لا يكشف شيئاً آخر من الإعدادات. */
export async function adminPhone(q: Queryable): Promise<string | null> {
  const setting = await one<{ value: unknown }>(q, "select value from settings where key = 'admin_phone'");
  return typeof setting?.value === "string" && setting.value ? setting.value : null;
}

export interface CircleRow {
  id: number; branch_id: number; teacher_id: number; name: string; gender: "male" | "female";
  meeting_days: number; status: string; branch_name: string; teacher_name: string;
  /** R27: سبت بداية الفرع في النظام. null: لم يبدأ */
  live_from: string | null;
}

/** الحلقة، بعد التحقق أنها في نطاق المستخدم. */
export async function circleInScope(q: Queryable, user: AuthUser, circleId: number): Promise<CircleRow> {
  const c = await one<CircleRow>(
    q,
    `select c.id, c.branch_id, c.teacher_id, c.name, c.gender, c.meeting_days, c.status,
            b.name as branch_name, t.full_name as teacher_name, b.live_from
       from circles c join branches b on b.id = c.branch_id join teachers t on t.id = c.teacher_id
      where c.id = $1`,
    [circleId],
  );
  if (!c) throw notFound("الحلقة غير موجودة.");
  authorizeCircle(user, c.id, c.branch_id);
  return c;
}

/** الفرع، بعد التحقق أنه في نطاق المستخدم. */
export async function getBranch(q: Queryable, user: AuthUser, branchId: number): Promise<BranchDTO> {
  authorizeBranch(user, branchId);
  const b = await one<BranchDTO>(q,
    `select id, name, status, live_from as "liveFrom", official_at as "officialAt" from branches where id = $1`, [branchId]);
  if (!b) throw notFound("الفرع غير موجود.");
  return b;
}
