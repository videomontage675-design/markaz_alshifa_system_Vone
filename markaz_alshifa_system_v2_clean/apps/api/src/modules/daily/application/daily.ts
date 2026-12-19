import { isValidRange, readRange, todayAtCenter, type DailyAttendanceStatus, type DailyRecitationTypeDTO, type Range } from "@alshifa/domain";
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../../shared/context";
import { one, type Queryable } from "../../../shared/db/db";
import { badRequest, conflict, int, isoDate, oneOf, optStr, str } from "../../../shared/http";
import { positionColumns, positionSelect, positionValues, takePosition, type PositionFields } from "../../../shared/persistence/positions";
import type { AuthUser } from "../../identity/index";
import { authorize } from "../../access/index";
import { circleInScope } from "../../organization/index";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ATTENDANCE = ["present", "absent", "late", "excused"] as const satisfies readonly DailyAttendanceStatus[];

function validDate(value: unknown, now: Date): string {
  const date = isoDate(value, "اليوم");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw badRequest("تاريخ اليوم غير صحيح.");
  }
  if (date > todayAtCenter(now)) throw badRequest("لا يمكن تسجيل حضور أو تسميع في يوم قادم.");
  return date;
}

function commandKey(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw badRequest("مفتاح المزامنة غير صالح.");
  return value.toLowerCase();
}

function parsedRange(value: unknown): Range {
  const range = readRange(value);
  if (!range || !isValidRange(range)) throw badRequest("موضع التسميع غير صالح.");
  return range;
}

async function lockKey(q: Queryable, key: string) {
  await q.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [key, "daily"]);
}

async function lockStudentDay(q: Queryable, studentId: number, date: string) {
  await q.query("select pg_advisory_xact_lock(hashtext($1), hashtext($2))", [`${studentId}:${date}`, "daily-record"]);
}

async function priorCommand<T>(q: Queryable, key: string, kind: string): Promise<T | undefined> {
  const prior = await one<{ kind: string; result: T }>(
    q, "select kind, result from daily_processed_commands where idempotency_key = $1", [key],
  );
  if (!prior) return undefined;
  if (prior.kind !== kind) throw conflict("استُخدم مفتاح المزامنة لعملية أخرى.");
  return prior.result;
}

async function saveCommand(q: Queryable, key: string, kind: string, result: unknown) {
  await q.query(
    "insert into daily_processed_commands (idempotency_key, kind, result) values ($1, $2, $3::jsonb)",
    [key, kind, JSON.stringify(result)],
  );
}

async function requireStudentInCircle(q: Queryable, circleId: number, studentId: number) {
  const student = await one<{ id: number }>(
    q, "select id from students where id = $1 and circle_id = $2", [studentId, circleId],
  );
  if (!student) throw badRequest("الطالب ليس من الحلقة المحددة.");
}

export async function saveAttendance(
  ctx: AppContext,
  user: AuthUser,
  body: Record<string, unknown>,
): Promise<{ id: number; duplicate: boolean }> {
  authorize(user, "week.submit");
  const key = commandKey(body.idempotencyKey);
  const circleId = int(body.circleId, "الحلقة", 1);
  const studentId = int(body.studentId, "الطالب", 1);
  const date = validDate(body.date, ctx.now());
  const status = oneOf(body.status, ATTENDANCE, "الحضور");
  const note = optStr(body.note, "الملاحظة", 200);

  return ctx.db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    await requireStudentInCircle(q, circle.id, studentId);
    await lockKey(q, key);
    const prior = await priorCommand<{ id: number }>(q, key, "attendance");
    if (prior) return { ...prior, duplicate: true };
    await lockStudentDay(q, studentId, date);
    if (status === "absent" && await one(
      q, "select 1 from daily_recitations where student_id = $1 and recitation_date = $2 limit 1", [studentId, date],
    )) {
      throw conflict("لا يمكن تسجيل الغياب الكامل لطالب لديه تسميع محفوظ لهذا اليوم.");
    }
    const existing = await one<{ circle_id: number }>(
      q, "select circle_id from daily_attendance where student_id = $1 and attendance_date = $2", [studentId, date],
    );
    if (existing && existing.circle_id !== circle.id) {
      throw conflict("سُجّل حضور الطالب في حلقة أخرى لهذا اليوم.");
    }

    const [row] = await q.query<{ id: number }>(
      `insert into daily_attendance (student_id, circle_id, attendance_date, status, note, recorded_by)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (student_id, attendance_date) do update
         set circle_id = excluded.circle_id, status = excluded.status, note = excluded.note,
             recorded_by = excluded.recorded_by, recorded_at = now(), updated_at = now()
       where daily_attendance.circle_id = excluded.circle_id
       returning id`,
      [studentId, circle.id, date, status, note, user.id],
    );
    if (!row) throw conflict("سُجّل حضور الطالب في حلقة أخرى لهذا اليوم.");
    const result = { id: row.id };
    await saveCommand(q, key, "attendance", result);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'daily_attendance_saved', 'daily_attendance', $2, $3)",
      [user.id, String(row.id), JSON.stringify({ circleId, date, studentId, status })],
    );
    return { ...result, duplicate: false };
  });
}

export async function saveRecitation(
  ctx: AppContext,
  user: AuthUser,
  body: Record<string, unknown>,
): Promise<{ id: string; duplicate: boolean }> {
  authorize(user, "week.submit");
  const key = commandKey(body.idempotencyKey);
  const id = typeof body.id === "string" && UUID.test(body.id) ? body.id.toLowerCase() : randomUUID();
  const circleId = int(body.circleId, "الحلقة", 1);
  const studentId = int(body.studentId, "الطالب", 1);
  const date = validDate(body.date, ctx.now());
  const typeCode = str(body.typeCode, "نوع التسميع", 31);
  const range = parsedRange(body.range);
  const grade = optStr(body.grade, "التقدير", 30);
  const note = optStr(body.note, "الملاحظة", 200);

  return ctx.db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    await requireStudentInCircle(q, circle.id, studentId);
    await lockKey(q, key);
    const prior = await priorCommand<{ id: string }>(q, key, "recitation");
    if (prior) return { ...prior, duplicate: true };
    await lockStudentDay(q, studentId, date);

    if (!await one(q, "select 1 from daily_recitation_types where code = $1 and is_active", [typeCode])) {
      throw badRequest("نوع التسميع غير معروف أو موقوف.");
    }
    if (grade && !await one(q, "select 1 from grade_scale where code = $1 and is_active", [grade])) {
      throw badRequest("التقدير غير معروف أو موقوف.");
    }
    const attendance = await one<{ status: DailyAttendanceStatus }>(
      q, "select status from daily_attendance where student_id = $1 and attendance_date = $2", [studentId, date],
    );
    if (!attendance || attendance.status === "absent") {
      throw conflict("سجّل حضور الطالب أولاً؛ الغائب غياباً كاملاً لا يُسجل له تسميع.");
    }

    const positionNames = positionColumns("daily");
    const values = positionValues(range, "daily");
    const columns = ["id", "student_id", "circle_id", "recitation_date", "type_code", ...positionNames, "grade", "note", "recorded_by"];
    const params = [id, studentId, circle.id, date, typeCode, ...values, grade, note, user.id];
    const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
    const update = [
      "circle_id = excluded.circle_id", "type_code = excluded.type_code",
      ...positionNames.map((column) => `${column} = excluded.${column}`),
      "grade = excluded.grade", "note = excluded.note", "recorded_by = excluded.recorded_by", "updated_at = now()",
    ].join(", ");
    const [row] = await q.query<{ id: string }>(
      `insert into daily_recitations (${columns.join(", ")}) values (${placeholders})
       on conflict (id) do update set ${update}
       where daily_recitations.student_id = excluded.student_id
         and daily_recitations.circle_id = excluded.circle_id
         and daily_recitations.recitation_date = excluded.recitation_date
       returning id`,
      params,
    );
    if (!row) throw conflict("سجل التسميع لا يخص الطالب أو اليوم المحدد.");
    const result = { id: row.id };
    await saveCommand(q, key, "recitation", result);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'daily_recitation_saved', 'daily_recitation', $2, $3)",
      [user.id, row.id, JSON.stringify({ circleId, date, studentId, typeCode, range })],
    );
    return { ...result, duplicate: false };
  });
}

export async function dayRecords(q: Queryable, user: AuthUser, circleId: number, date: string) {
  const circle = await circleInScope(q, user, circleId);
  const attendance = await q.query<{
    studentId: number; status: DailyAttendanceStatus; note: string | null; recordedAt: string;
  }>(
    `select student_id as "studentId", status, note, recorded_at as "recordedAt"
       from daily_attendance where circle_id = $1 and attendance_date = $2 order by student_id`,
    [circle.id, date],
  );
  const rows = await q.query<{
    id: string; studentId: number; typeCode: string; grade: string | null; note: string | null; recordedAt: string;
  } & PositionFields<"range">>(
    `select id, student_id as "studentId", type_code as "typeCode", grade, note, recorded_at as "recordedAt",
            ${positionSelect("r", "daily", "range")}
       from daily_recitations r where circle_id = $1 and recitation_date = $2 order by recorded_at, id`,
    [circle.id, date],
  );
  return {
    attendance,
    recitations: rows.map((row) => {
      const [range, rest] = takePosition(row, "range");
      if (!range) throw new Error("daily_recitations row has no range");
      return { ...rest, range };
    }),
  };
}

export async function listRecitationTypes(q: Queryable, includeInactive = false): Promise<DailyRecitationTypeDTO[]> {
  return q.query<DailyRecitationTypeDTO>(
    `select code, label, is_active as "isActive", sort_order as "sortOrder"
       from daily_recitation_types ${includeInactive ? "" : "where is_active"}
      order by sort_order, code`,
  );
}

export async function saveRecitationTypes(
  ctx: AppContext,
  user: AuthUser,
  value: unknown,
): Promise<void> {
  authorize(user, "admin.settings");
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) throw badRequest("قائمة أنواع التسميع غير صالحة.");
  const types = value.map((item, index) => {
    if (!item || typeof item !== "object") throw badRequest("نوع التسميع غير صالح.");
    const row = item as Record<string, unknown>;
    const code = str(row.code, "رمز نوع التسميع", 31);
    if (!/^[a-z][a-z0-9_]{1,30}$/.test(code)) throw badRequest("رمز النوع بحروف لاتينية صغيرة وأرقام وشرطة سفلية.");
    if (typeof row.isActive !== "boolean") throw badRequest("حالة نوع التسميع غير صالحة.");
    return { code, label: str(row.label, "اسم نوع التسميع", 50), isActive: row.isActive, sortOrder: index + 1 };
  });
  if (new Set(types.map((t) => t.code)).size !== types.length) throw badRequest("رمز نوع التسميع مكرر.");
  if (new Set(types.map((t) => t.label)).size !== types.length) throw badRequest("اسم نوع التسميع مكرر.");
  if (!types.some((t) => t.isActive)) throw badRequest("يجب إبقاء نوع تسميع واحد على الأقل مفعّلاً.");

  await ctx.db.tx(async (q) => {
    await q.query("update daily_recitation_types set is_active = false");
    for (const type of types) {
      await q.query(
        `insert into daily_recitation_types (code, label, is_active, sort_order)
         values ($1, $2, $3, $4)
         on conflict (code) do update set label = excluded.label, is_active = excluded.is_active, sort_order = excluded.sort_order`,
        [type.code, type.label, type.isActive, type.sortOrder],
      );
    }
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'daily_recitation_types_update', 'daily_recitation_types', 'all', $2)",
      [user.id, JSON.stringify(types)],
    );
  }).catch((error: unknown) => {
    if ((error as { code?: string }).code === "23505") throw conflict("يوجد نوع تسميع بهذا الاسم.");
    throw error;
  });
}

export function parseDate(value: unknown, now: Date): string {
  return validDate(value, now);
}
