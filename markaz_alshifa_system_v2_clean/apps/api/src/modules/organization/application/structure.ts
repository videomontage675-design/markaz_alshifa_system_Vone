// إعداد المركز (ق-01، م غ-10): الفروع والحلقات والمعلمون والإعدادات وسلّم التقدير. الحسابات انتقلت إلى وحدة الهوية.
// كل شيء بيانات لا شيفرة: إضافة فرع تاسع لا تحتاج تعديلاً تقنياً.
import type { PeriodLimit } from "@alshifa/domain";
import type { Db, Queryable } from "../../../shared/db/db";
import { one } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { badRequest, conflict, int, notFound, oneOf, optStr, str } from "../../../shared/http";
import { authorize } from "../../access/index";

const audit = (q: Queryable, user: AuthUser, action: string, entity: string, id: unknown, details?: unknown) =>
  q.query(
    "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, $2, $3, $4, $5)",
    [user.id, action, entity, String(id), details === undefined ? null : JSON.stringify(details)],
  );

/** أخطاء القيود الفريدة برسالة عربية بدل خطأ عام. */
async function unique<T>(fn: () => Promise<T>, msg: string): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw conflict(msg);
    throw e;
  }
}

// ─── الفروع ────────────────────────────────────────────────
export async function saveBranch(db: Db, user: AuthUser, id: number | null, b: Record<string, unknown>) {
  authorize(user, "admin.structure");
  const name = b.name === undefined ? undefined : str(b.name, "اسم الفرع", 60);
  const status = b.status === undefined ? undefined : oneOf(b.status, ["active", "suspended"] as const, "حالة الفرع");
  return unique(() => db.tx(async (q) => {
    if (id === null) {
      if (!name) throw badRequest("أدخل اسم الفرع.");
      const [r] = await q.query<{ id: number }>("insert into branches (name) values ($1) returning id", [name]);
      await audit(q, user, "branch_add", "branch", r!.id, { name });
      return r!;
    }
    const r = await one<{ id: number }>(
      q, "update branches set name = coalesce($2, name), status = coalesce($3, status) where id = $1 returning id",
      [id, name ?? null, status ?? null]);
    if (!r) throw notFound("الفرع غير موجود.");
    await audit(q, user, "branch_update", "branch", id, b);
    return r;
  }), "يوجد فرع بهذا الاسم.");
}

// ─── المعلمون ──────────────────────────────────────────────
export async function saveTeacher(db: Db, user: AuthUser, id: number | null, b: Record<string, unknown>) {
  authorize(user, "admin.structure");
  return db.tx(async (q) => {
    if (id === null) {
      const [r] = await q.query<{ id: number }>(
        "insert into teachers (full_name, phone, branch_id) values ($1, $2, $3) returning id",
        [str(b.fullName, "اسم المعلم", 120), optStr(b.phone, "الجوال", 30), int(b.branchId, "الفرع", 1)]);
      await audit(q, user, "teacher_add", "teacher", r!.id);
      return r!;
    }
    const r = await one<{ id: number }>(
      q,
      `update teachers set full_name = coalesce($2, full_name), phone = case when $5 then $3 else phone end,
              branch_id = coalesce($4, branch_id), is_active = coalesce($6, is_active) where id = $1 returning id`,
      [id, b.fullName === undefined ? null : str(b.fullName, "اسم المعلم", 120),
       b.phone === undefined ? null : optStr(b.phone, "الجوال", 30),
       b.branchId === undefined ? null : int(b.branchId, "الفرع", 1), b.phone !== undefined,
       typeof b.isActive === "boolean" ? b.isActive : null]);
    if (!r) throw notFound("المعلم غير موجود.");
    await audit(q, user, "teacher_update", "teacher", id, b);
    return r;
  });
}

// ─── الحلقات ───────────────────────────────────────────────
export async function saveCircle(db: Db, user: AuthUser, id: number | null, b: Record<string, unknown>) {
  authorize(user, "admin.structure");
  return unique(() => db.tx(async (q) => {
    if (id === null) {
      const branchId = int(b.branchId, "الفرع", 1);
      const teacherId = int(b.teacherId, "المعلم", 1);
      await assertTeacherInBranch(q, teacherId, branchId);
      const [r] = await q.query<{ id: number }>(
        `insert into circles (branch_id, teacher_id, name, gender, meeting_days) values ($1, $2, $3, $4, $5) returning id`,
        [branchId, teacherId, str(b.name, "اسم الحلقة", 60), oneOf(b.gender, ["male", "female"] as const, "الفئة"),
         int(b.meetingDays, "أيام الانعقاد", 1, 7)]);
      await audit(q, user, "circle_add", "circle", r!.id);
      return r!;
    }
    const cur = await one<{ branch_id: number }>(q, "select branch_id from circles where id = $1", [id]);
    if (!cur) throw notFound("الحلقة غير موجودة.");
    if (b.teacherId !== undefined) await assertTeacherInBranch(q, int(b.teacherId, "المعلم", 1), cur.branch_id);
    await q.query(
      `update circles set name = coalesce($2, name), teacher_id = coalesce($3, teacher_id),
              meeting_days = coalesce($4, meeting_days), status = coalesce($5, status) where id = $1`,
      [id, b.name === undefined ? null : str(b.name, "اسم الحلقة", 60),
       b.teacherId === undefined ? null : int(b.teacherId, "المعلم", 1),
       b.meetingDays === undefined ? null : int(b.meetingDays, "أيام الانعقاد", 1, 7),
       b.status === undefined ? null : oneOf(b.status, ["active", "inactive"] as const, "حالة الحلقة")]);
    await audit(q, user, "circle_update", "circle", id, b);
    return { id };
  }), "توجد في الفرع حلقة بهذا الاسم.");
}

async function assertTeacherInBranch(q: Queryable, teacherId: number, branchId: number) {
  const t = await one(q, "select 1 from teachers where id = $1 and branch_id = $2 and is_active", [teacherId, branchId]);
  if (!t) throw badRequest("المعلم ليس من معلمي هذا الفرع.");
}

// ─── الإعدادات وسلّم التقدير (م غ-10) ─────────────────────────
export async function saveSettings(db: Db, user: AuthUser, b: Record<string, unknown>) {
  authorize(user, "admin.settings");
  const values: [string, unknown][] = [];
  if (b.dropout_weeks !== undefined) values.push(["dropout_weeks", int(b.dropout_weeks, "مدة الانقطاع", 1, 26)]);
  if (b.default_direction !== undefined) {
    values.push(["default_direction", oneOf(b.default_direction, ["forward", "backward"] as const, "الاتجاه الافتراضي")]);
  }
  if (b.password_change_enabled !== undefined) {
    if (typeof b.password_change_enabled !== "boolean") throw badRequest("إعداد تغيير كلمة المرور غير صالح.");
    values.push(["password_change_enabled", b.password_change_enabled]);
  }
  if (b.admin_phone !== undefined) {
    // أرقام فقط بصيغة دولية دون «+» (كما يطلبها رابط واتساب)، أو فارغ لإزالته
    const phone = b.admin_phone === null ? "" : typeof b.admin_phone === "string" ? b.admin_phone.replace(/[\s+\-()]/g, "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/^00/, "") : null;
    // رقم محلي (يبدأ بصفر أو قصير بلا رمز الدولة) يفتح محادثة خاطئة في واتساب
    if (phone === null || (phone !== "" && !/^[1-9]\d{9,14}$/.test(phone))) throw badRequest("جوال مسؤول النظام غير صحيح: أرقام فقط مع رمز الدولة، مثل 967770000000.");
    values.push(["admin_phone", phone || null]);
  }
  if (b.upload_deadline !== undefined) {
    const d = b.upload_deadline as { weekday?: unknown; time?: unknown };
    const time = typeof d?.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time) ? d.time : null;
    if (!time) throw badRequest("وقت موعد الرفع غير صحيح.");
    values.push(["upload_deadline", { weekday: int(d.weekday, "يوم موعد الرفع", 0, 6), time }]);
  }
  // إعدادات الزمن (R25، R26): مرنة، يغيّرها المسؤول متى شاء
  if (b.study_last_day !== undefined) values.push(["study_last_day", int(b.study_last_day, "آخر يوم دراسي", 0, 6)]);
  if (b.school_year_start !== undefined) {
    const y = b.school_year_start as { month?: unknown; day?: unknown } | null;
    if (y === null) values.push(["school_year_start", null]);
    else {
      const month = int(y?.month, "شهر بداية العام الدراسي", 1, 12);
      const day = int(y?.day, "يوم بداية العام الدراسي", 1, [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!);
      values.push(["school_year_start", { month, day }]);
    }
  }
  // حدود التنبيه على الحضور: بالمئة وبالنقاط
  if (b.low_attendance !== undefined) values.push(["low_attendance", int(b.low_attendance, "حد الحضور المنخفض", 1, 100)]);
  if (b.drop_alert !== undefined) values.push(["drop_alert", int(b.drop_alert, "حد هبوط الحضور", 1, 100)]);
  if (b.report_max !== undefined) {
    const r = b.report_max as Record<string, unknown> | null;
    if (!r || typeof r !== "object") throw badRequest("أطول فترة للتقارير غير صحيحة.");
    const limit = (v: unknown, who: string): PeriodLimit | null => {
      if (v === null) return null;
      const l = v as { count?: unknown; unit?: unknown };
      const unit = oneOf(l?.unit, ["week", "month"] as const, `وحدة أطول فترة ${who}`);
      return { unit, count: int(l?.count, `أطول فترة ${who}`, 1, unit === "week" ? 104 : 60) };
    };
    values.push(["report_max", { supervisor: limit(r.supervisor, "للمشرف"), manager: limit(r.manager, "للمديرة") }]);
  }
  await db.tx(async (q) => {
    for (const [key, value] of values) {
      await q.query(
        `insert into settings (key, value, updated_by, updated_at) values ($1, $2, $3, now())
         on conflict (key) do update set value = $2, updated_by = $3, updated_at = now()`,
        [key, JSON.stringify(value), user.id]);
    }
    await audit(q, user, "settings_update", "settings", "*", Object.fromEntries(values));
  });
}

export async function listGrades(q: Queryable) {
  return q.query<{ code: string; label: string; sortOrder: number; isActive: boolean }>(
    `select code, label, sort_order as "sortOrder", is_active as "isActive" from grade_scale order by sort_order`);
}

/** سلّم التقدير: تعديل التسميات والترتيب والإيقاف، وإضافة درجة. لا تُحذف درجة استُعملت. */
export async function saveGrades(db: Db, user: AuthUser, b: unknown) {
  authorize(user, "admin.settings");
  if (!Array.isArray(b) || !b.length || b.length > 10) throw badRequest("سلّم التقدير غير صالح.");
  const grades = b.map((g: Record<string, unknown>, i) => ({
    code: typeof g.code === "string" && /^[a-z_]{2,20}$/.test(g.code) ? g.code : `g${Date.now().toString(36)}${i}`,
    label: str(g.label, "تسمية التقدير", 30),
    isActive: g.isActive !== false,
    sortOrder: i + 1,
  }));
  if (!grades.some((g) => g.isActive)) throw badRequest("يبقى تقدير واحد مفعّل على الأقل.");
  await unique(() => db.tx(async (q) => {
    for (const g of grades) {
      await q.query(
        `insert into grade_scale (code, label, sort_order, is_active) values ($1, $2, $3, $4)
         on conflict (code) do update set label = $2, sort_order = $3, is_active = $4`,
        [g.code, g.label, g.sortOrder, g.isActive]);
    }
    await audit(q, user, "grades_update", "grade_scale", "*", grades);
  }), "تسميتان متطابقتان في سلّم التقدير.");
}
