// الطلاب (ق-02، ق-10، R1–R4): إضافة مع كشف التكرار، ونقل بسجله، وتغيير الحالة، وترتيب الدفتر.
import { isFourPartName, isValidRange, message, nameKey, readRange, todayAtCenter, type Direction, type Range, type StudentStatus } from "@alshifa/domain";
import type { Db, Queryable } from "../../../shared/db/db";
import { one } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { badRequest, conflict, int, isoDate, notFound, oneOf, optStr, str } from "../../../shared/http";
import { authorize } from "../../access/index";
import { positionColumns, positionValues } from "../../../shared/persistence/positions";
import { circleInScope } from "../../organization/index";

const STATUSES = ["regular", "dropout", "transferred", "khatim", "left"] as const;
const DIRECTIONS = ["forward", "backward"] as const;

export interface NewStudent {
  circleId: number;
  fullName: string;
  birthYear: number | null;
  guardianPhone: string | null;
  enrolledOn: string | null;
  direction: Direction;
  baseline: Range | null;
}

/** موضع الكشف الأول: الوحدة والمدى دون آيات. القراءة والحدود من الحزمة (سجل الوحدات)، لا أرقام ثابتة هنا. */
export function parseRange(v: unknown, what: string): Range | null {
  const read = readRange(v);
  const r = read && { unit: read.unit, from: read.from, to: read.to };
  if (r === undefined || (r && !isValidRange(r))) throw badRequest(`${what} غير صحيح.`);
  return r;
}

/** تاريخ الالتحاق: يوم صحيح، لا بعد اليوم بتوقيت المركز. */
export function enrolledDate(v: unknown): string {
  const d = isoDate(v, "تاريخ الالتحاق");
  if (Number.isNaN(Date.parse(`${d}T00:00:00Z`)) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw badRequest("تاريخ الالتحاق غير صحيح.");
  if (d > todayAtCenter()) throw badRequest("تاريخ الالتحاق لا يكون بعد اليوم.");
  return d;
}

export function parseNewStudent(b: Record<string, unknown>): NewStudent {
  const fullName = str(b.fullName, "اسم الطالب", 120).replace(/\s+/g, " ");
  if (!isFourPartName(fullName)) throw badRequest(message("ROSTER_NAME_SHORT"));
  return {
    circleId: int(b.circleId, "الحلقة", 1),
    fullName,
    birthYear: b.birthYear === null || b.birthYear === undefined || b.birthYear === "" ? null : int(b.birthYear, "سنة الميلاد", 1940, 2100),
    guardianPhone: optStr(b.guardianPhone, "جوال ولي الأمر", 30),
    // دونه: اليوم بتوقيت المركز، لا current_date في القاعدة (UTC، فيتأخر يوماً بين منتصف الليل والثالثة فجراً)
    enrolledOn: b.enrolledOn ? enrolledDate(b.enrolledOn) : todayAtCenter(),
    direction: oneOf(b.direction, DIRECTIONS, "اتجاه الحفظ"),
    baseline: parseRange(b.baseline, "موضع الحفظ"),
  };
}

/** R2: طالب في الفرع نفسه بالاسم الرباعي نفسه؟ */
export async function findDuplicate(q: Queryable, branchId: number, key: string): Promise<{ id: number } | undefined> {
  return one<{ id: number }>(
    q,
    `select st.id from students st join circles c on c.id = st.circle_id
      where c.branch_id = $1 and st.name_key = $2 order by st.id limit 1`,
    [branchId, key],
  );
}

export async function insertStudent(q: Queryable, s: NewStudent, gender: "male" | "female"): Promise<number> {
  const [r] = await q.query<{ id: number }>(
    `insert into students (full_name, name_key, gender, birth_year, circle_id, guardian_phone, enrolled_on,
                           memorization_direction, notebook_order, ${positionColumns("baseline").join(", ")})
     values ($1, $2, $3, $4, $5, $6, coalesce($7::date, current_date), $8,
             (select coalesce(max(notebook_order), 0) + 1 from students where circle_id = $5),
             ${positionColumns("baseline").map((_, i) => `$${i + 9}`).join(", ")})
     returning id`,
    [s.fullName, nameKey(s.fullName), gender, s.birthYear, s.circleId, s.guardianPhone, s.enrolledOn, s.direction,
     ...positionValues(s.baseline, "baseline")],
  );
  return r!.id;
}

/** إضافة طالب (المشرف لفروعه، أو مسؤول النظام). التكرار ينبّه ولا يُنشئ سجلاً حتى يؤكَّد (R2). */
/** الانتقال بين منتظم ومنقطع تقرره قاعدة المنقطع بعد كل رفع (R11). */
export async function setStatus(q: Queryable, studentId: number, status: "regular" | "dropout"): Promise<void> {
  await q.query("update students set status = $2, updated_at = now() where id = $1", [studentId, status]);
}

export async function addStudent(db: Db, user: AuthUser, body: Record<string, unknown>): Promise<{ id: number }> {
  authorize(user, "students.manage");
  const s = parseNewStudent(body);
  return db.tx(async (q) => {
    const circle = await circleInScope(q, user, s.circleId);
    const dup = await findDuplicate(q, circle.branch_id, nameKey(s.fullName));
    if (dup && body.confirmDuplicate !== true) {
      throw conflict(message("ROSTER_DUPLICATE_BRANCH", { id: dup.id }), { duplicateOf: dup.id });
    }
    const id = await insertStudent(q, s, circle.gender);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id) values ($1, 'student_add', 'student', $2)",
      [user.id, String(id)],
    );
    return { id };
  });
}

async function studentInScope(q: Queryable, user: AuthUser, id: number) {
  const st = await one<{ id: number; circle_id: number; status: StudentStatus }>(
    q, "select id, circle_id, status from students where id = $1", [id]);
  if (!st) throw notFound("الطالب غير موجود.");
  const circle = await circleInScope(q, user, st.circle_id);
  return { st, circle };
}

/** تعديل بيانات الطالب أو حالته (ج-9: «خاتم» و«مغادر» يغيّرها المشرف يدوياً). لا حذف أبداً (R4). */
export async function updateStudent(db: Db, user: AuthUser, id: number, b: Record<string, unknown>): Promise<void> {
  authorize(user, "students.manage");
  await db.tx(async (q) => {
    const { st } = await studentInScope(q, user, id);
    const sets: string[] = [];
    const vals: unknown[] = [];
    const set = (col: string, v: unknown) => { vals.push(v); sets.push(`${col} = $${vals.length + 1}`); };
    if (b.status !== undefined) set("status", oneOf(b.status, STATUSES, "الحالة"));
    if (b.guardianPhone !== undefined) set("guardian_phone", optStr(b.guardianPhone, "جوال ولي الأمر", 30));
    if (b.birthYear !== undefined) set("birth_year", b.birthYear === null ? null : int(b.birthYear, "سنة الميلاد", 1940, 2100));
    if (b.direction !== undefined) set("memorization_direction", oneOf(b.direction, DIRECTIONS, "اتجاه الحفظ"));
    if (b.baseline !== undefined) {
      const baseline = parseRange(b.baseline, "موضع الحفظ");
      // الموضع يُغيَّر منفرداً كسجل حالٍ، والسجل السابق لا يُعاد بناؤه.
      const values = positionValues(baseline, "baseline");
      positionColumns("baseline").forEach((column, i) => set(column, values[i]));
    }
    if (b.enrolledOn !== undefined) set("enrolled_on", enrolledDate(b.enrolledOn));
    if (b.fullName !== undefined) {
      const name = str(b.fullName, "اسم الطالب", 120).replace(/\s+/g, " ");
      if (!isFourPartName(name)) throw badRequest(message("ROSTER_NAME_SHORT"));
      set("full_name", name);
      set("name_key", nameKey(name));
    }
    if (!sets.length) return;
    await q.query(`update students set ${sets.join(", ")}, updated_at = now() where id = $1`, [id, ...vals]);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'student_update', 'student', $2, $3)",
      [user.id, String(id), JSON.stringify({ from: st.status, ...b })],
    );
  });
}

/** ق-10: ينتقل الطالب برقمه وسجله (R3)، ويُحفظ تاريخ النقل. الوجهة قد تكون في فرع آخر. */
export async function transferStudent(db: Db, user: AuthUser, id: number, b: Record<string, unknown>): Promise<void> {
  authorize(user, "students.manage");
  const toCircleId = int(b.toCircleId, "الحلقة الجديدة", 1);
  const on = b.on ? isoDate(b.on, "تاريخ النقل") : null;
  await db.tx(async (q) => {
    const { st } = await studentInScope(q, user, id);
    if (st.circle_id === toCircleId) throw badRequest("الطالب في هذه الحلقة أصلاً.");
    const to = await circleInScope(q, user, toCircleId);
    if (to.status !== "active") throw notFound("الحلقة الجديدة غير موجودة أو موقوفة.");
    await q.query(
      `update students set circle_id = $2, updated_at = now(),
              notebook_order = (select coalesce(max(notebook_order), 0) + 1 from students where circle_id = $2)
        where id = $1`, [id, toCircleId]);
    await q.query(
      `insert into student_transfers (student_id, from_circle_id, to_circle_id, transferred_on, by_user_id)
       values ($1, $2, $3, coalesce($4::date, current_date), $5)`, [id, st.circle_id, toCircleId, on, user.id]);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'student_transfer', 'student', $2, $3)",
      [user.id, String(id), JSON.stringify({ from: st.circle_id, to: toCircleId })],
    );
  });
}

/** ترتيب الدفتر الورقي (§6: «ويمكن تعديله»). */
export async function reorderCircle(db: Db, user: AuthUser, circleId: number, b: Record<string, unknown>): Promise<void> {
  authorize(user, "students.manage");
  if (!Array.isArray(b.studentIds)) throw badRequest("الترتيب غير صالح.");
  const ids = b.studentIds.map((x) => int(x, "رقم الطالب", 1));
  await db.tx(async (q) => {
    await circleInScope(q, user, circleId);
    const inCircle = (await q.query<{ id: number }>("select id from students where circle_id = $1", [circleId])).map((r) => r.id);
    if (ids.some((x) => !inCircle.includes(x))) throw badRequest("في الترتيب طالب ليس من هذه الحلقة.");
    await q.query(
      `update students st set notebook_order = u.ord from unnest($1::int[], $2::int[]) as u(id, ord) where st.id = u.id`,
      [ids, ids.map((_, i) => i + 1)],
    );
  });
}

export async function memorizationPaths(q: Queryable) {
  return q.query<{ code: string; label: string; kind: string }>(
    "select code, label, kind from memorization_paths where is_active order by sort_order",
  );
}

export async function studentMemorizationPath(q: Queryable, user: AuthUser, studentId: number) {
  await studentInScope(q, user, studentId);
  return one<{
    pathCode: string; label: string; kind: string; startUnit: string | null;
    startNumber: number | null; startAyah: number | null; startPage: number | null; changedAt: string;
  }>(
    q,
    `select p.path_code as "pathCode", m.label, m.kind,
            p.start_unit as "startUnit", p.start_number as "startNumber",
            p.start_ayah as "startAyah", p.start_page as "startPage",
            p.changed_at as "changedAt"
       from student_memorization_paths p join memorization_paths m on m.code = p.path_code
      where p.student_id = $1 order by p.changed_at desc, p.id desc limit 1`,
    [studentId],
  );
}

export async function setStudentMemorizationPath(db: Db, user: AuthUser, studentId: number, b: Record<string, unknown>) {
  authorize(user, "students.manage");
  const pathCode = str(b.pathCode, "مسار الحفظ", 30);
  await db.tx(async (q) => {
    await studentInScope(q, user, studentId);
    const path = await one<{ code: string }>(
      q, "select code from memorization_paths where code = $1 and is_active", [pathCode]);
    if (!path) throw badRequest("مسار الحفظ غير معروف.");
    const start = b.start ? readRange(b.start) : null;
    if (start === undefined) throw badRequest("نقطة البداية غير صالحة.");
    if (start && !isValidRange(start)) throw badRequest("نقطة البداية خارج حدود الموضع.");
    await q.query(
      `insert into student_memorization_paths
         (student_id, path_code, start_unit, start_number, start_ayah, start_page, changed_by)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [studentId, pathCode, start?.unit ?? null, start?.from ?? null,
       start?.fromAyah ?? null, start?.unit === "page" ? start.to : null, user.id],
    );
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'memorization_path_change', 'student', $2, $3)",
      [user.id, String(studentId), JSON.stringify({ pathCode, start: start ?? null })],
    );
  });
}

/** دليل الحلقات للنقل: الاسم والفرع فقط، دون أي بيانات طلاب. */
export async function circleDirectory(q: Queryable, user: AuthUser) {
  authorize(user, "students.directory");
  const ids = user.circleIds ?? null;
  const branches = user.branchIds;
  return q.query<{ id: number; name: string; branchName: string; branchId: number; gender: string }>(
    `select c.id, c.name, b.name as "branchName", b.id as "branchId", c.gender from circles c join branches b on b.id = c.branch_id
      where c.status = 'active' and b.status = 'active'
        and ($1::int[] is null or c.id = any($1))
        and ($2::smallint[] is null or c.branch_id = any($2))
      order by b.id, c.id`,
    [ids, branches],
  );
}
