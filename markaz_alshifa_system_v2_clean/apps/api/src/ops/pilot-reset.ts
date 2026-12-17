// مسح بيانات التجربة قبل البداية الموحدة لكل الفروع (قرار 15 ديسمبر 2026):
// تُمسح أسابيع الفرع التجريبي وما تفرّع عنها، ويبقى ما سواها: الحسابات والحلقات والمعلمون والطلاب.
// تُشغَّل مرة واحدة من السطر (src/scripts/pilot-reset.ts)، ولا يصل إليها التطبيق، فلا أثر لها على أدائه.
import type { Db, Queryable } from "../shared/db/db";

export interface PilotResetCounts {
  submissions: number;
  records: number;
  editRequests: number;
  commands: number;
  monthlyReports: number;
  notifications: number;
  /** وصفهم النظام «منقطعين» من كشوف التجربة، فيعودون منتظمين */
  dropoutsReset: number;
  /** جعلتهم الإدارة «منقطعين» بيدها، فيبقون كما هم */
  dropoutsKept: number;
}

export interface PilotResetResult {
  branch: { id: number; name: string };
  applied: boolean;
  counts: PilotResetCounts;
}

export class PilotResetError extends Error {}

// كشوف الفرع، وطلابه. $1 رقم الفرع في كل استعلام.
const SUBS = "select s.id from week_submissions s join circles c on c.id = s.circle_id where c.branch_id = $1";
const CIRCLES = "select id from circles where branch_id = $1";
// «منقطع» بيد الإدارة: آخر تعديل يدوي لحال الطالب جعله منقطعاً (students.ts يكتب student_update في السجل)
const MANUAL_DROPOUT = `exists (
  select 1 from (
    select a.details->>'status' as status from audit_log a
     where a.action = 'student_update' and a.entity = 'student' and a.entity_id = st.id::text and a.details ? 'status'
     order by a.id desc limit 1) last
   where last.status = 'dropout')`;
const DROPOUTS = `from students st where st.status = 'dropout' and st.circle_id in (${CIRCLES})`;

const count = async (q: Queryable, sql: string, params: unknown[] = []) =>
  (await q.query<{ n: number }>(`select count(*)::int as n ${sql}`, params))[0]!.n;

async function countAll(q: Queryable, branchId: number): Promise<PilotResetCounts> {
  return {
    submissions: await count(q, `from (${SUBS}) x`, [branchId]),
    records: await count(q, `from weekly_records where submission_id in (${SUBS})`, [branchId]),
    editRequests: await count(q, `from week_edit_requests where submission_id in (${SUBS})`, [branchId]),
    commands: await count(q, `from processed_commands where submission_id in (${SUBS})`, [branchId]),
    monthlyReports: await count(q, `from monthly_reports where circle_id in (${CIRCLES})`, [branchId]),
    // التنبيهات لا تحمل الفرع. قبل البداية الموحدة لا نشاط إلا التجربة، فتُمسح كلها، وروابطها تشير إلى كشوف ستزول.
    notifications: await count(q, "from notifications"),
    dropoutsReset: await count(q, `${DROPOUTS} and not ${MANUAL_DROPOUT}`, [branchId]),
    dropoutsKept: await count(q, `${DROPOUTS} and ${MANUAL_DROPOUT}`, [branchId]),
  };
}

/**
 * apply = false (الأصل): يعدّ ما سيُمسح ولا يغيّر شيئاً.
 * apply = true: يمسح، بشرط أن يكون confirm اسم الفرع نفسه. كله في معاملة واحدة: يتم كله أو لا يتم شيء.
 */
export async function pilotReset(db: Db, opts: { branch: string; apply?: boolean; confirm?: string }): Promise<PilotResetResult> {
  return db.tx(async (q) => {
    const id = /^\d+$/.test(opts.branch) ? Number(opts.branch) : null;
    const branch = (await q.query<{ id: number; name: string }>(
      "select id, name from branches where id = $1 or name = $2 for update", [id, opts.branch.trim()]))[0];
    if (!branch) throw new PilotResetError(`لا فرع بهذا الاسم أو الرقم: ${opts.branch}`);

    const counts = await countAll(q, branch.id);
    if (!opts.apply) return { branch, applied: false, counts };
    if (opts.confirm?.trim() !== branch.name) {
      throw new PilotResetError(`للمسح اكتب اسم الفرع كما هو للتأكيد: ${branch.name}`);
    }

    // الترتيب يتبع المفاتيح: ما يشير إلى الكشف أولاً، ثم الكشف (وسجلات طلابه تُمسح معه)
    await q.query(`delete from week_edit_requests where submission_id in (${SUBS})`, [branch.id]);
    await q.query(`delete from processed_commands where submission_id in (${SUBS})`, [branch.id]);
    await q.query(`delete from week_submissions where id in (${SUBS})`, [branch.id]);
    await q.query(`delete from monthly_reports where circle_id in (${CIRCLES})`, [branch.id]);
    await q.query("delete from notifications");
    await q.query(`update students st set status = 'regular', updated_at = now() where st.status = 'dropout'
                     and st.circle_id in (${CIRCLES}) and not ${MANUAL_DROPOUT}`, [branch.id]);
    // يعود الفرع «لم يبدأ»، وتحدد المديرة بعدها البداية الموحدة
    await q.query("update branches set live_from = null, official_at = null, official_by = null where id = $1", [branch.id]);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values (null, 'pilot_reset', 'branch', $1, $2)",
      [String(branch.id), JSON.stringify(counts)],
    );
    return { branch, applied: true, counts };
  });
}
