// تقرير الداعمين (ق-12): أرقام مجمّعة لفترة وفروع تختارها المديرة.
// أرقام مجمّعة فقط (أ-9): الاستعلامات لا تُرجع إلى هنا اسماً، والناتج لا يحمل رقم طالب.

import { completedJuz, weeksOfMonth, type Direction, type SupportersFigures, type SupportersReportDTO, type Unit } from "@alshifa/domain";
import type { Queryable } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { badRequest, requireRole } from "../http";
import { toRange } from "./week-data";

export async function supportersReport(
  q: Queryable, user: AuthUser, from: string, to: string, branchIds: number[], now = new Date(),
): Promise<SupportersReportDTO> {
  requireRole(user, "manager");
  if (from > to) throw badRequest("بداية الفترة بعد نهايتها.");
  const firstWeek = weeksOfMonth(from)[0]!;
  const lastWeek = weeksOfMonth(to).at(-1)!;
  // R27: الفرع الذي لم يبدأ قبل نهاية الفترة لا يدخل التقرير
  const branches = await q.query<{ id: number; name: string }>(
    "select id, name from branches where id = any($1::smallint[]) and live_from <= $2 order by id", [branchIds, lastWeek]);
  if (!branches.length) throw badRequest("اختر فرعاً واحداً على الأقل.");
  const ids = branches.map((b) => b.id);

  const [students, circles, attendance, positions] = await Promise.all([
    q.query<{ id: number; branch_id: number; status: string; direction: Direction; finished: boolean; bu: Unit | null; bf: number | null; bt: number | null }>(
      `select st.id, c.branch_id, st.status, st.memorization_direction as direction,
              coalesce(st.status = 'khatim' and to_char(st.status_since, 'YYYY-MM') between $2 and $3, false) as finished,
              st.initial_hifz_unit as bu, st.initial_hifz_from as bf, st.initial_hifz_to as bt
         from students st join circles c on c.id = st.circle_id where c.branch_id = any($1::smallint[])`, [ids, from, to]),
    q.query<{ branch_id: number; n: number }>(
      `select branch_id, count(*)::int as n from circles where status = 'active' and branch_id = any($1::smallint[])
        group by branch_id`, [ids]),
    q.query<{ branch_id: number; attended: number; total: number }>(
      `select c.branch_id, sum(greatest(0, s.meeting_days - r.absence_days - r.excuse_days))::int as attended,
              sum(s.meeting_days)::int as total
         from week_submissions s join circles c on c.id = s.circle_id join weekly_records r on r.submission_id = s.id
        where c.branch_id = any($1::smallint[]) and s.week_start between $2 and $3 group by c.branch_id`,
      [ids, firstWeek, lastWeek]),
    // موضع كل طالب قبل الفترة، وفي أول كشف فيها، وفي آخر كشف
    q.query<{ student_id: number; phase: "before" | "first" | "last"; unit: Unit; from: number; to: number; fa: number | null; ta: number | null }>(
      `with r as (
          select r.student_id, r.week_start, r.hifz_unit as unit, r.hifz_from as "from", r.hifz_to as "to",
                 r.hifz_from_ayah as fa, r.hifz_to_ayah as ta
            from weekly_records r join students st on st.id = r.student_id join circles c on c.id = st.circle_id
           where c.branch_id = any($1::smallint[]) and r.week_start <= $3)
       (select distinct on (student_id) 'before' as phase, r.* from r where week_start < $2 order by student_id, week_start desc)
       union all
       (select distinct on (student_id) 'first' as phase, r.* from r where week_start >= $2 order by student_id, week_start)
       union all
       (select distinct on (student_id) 'last' as phase, r.* from r where week_start >= $2 order by student_id, week_start desc)`,
      [ids, firstWeek, lastWeek]),
  ]);
  const at = new Map(positions.map((p) => [`${p.student_id}:${p.phase}`, toRange(p.unit, p.from, p.to, p.fa, p.ta)!]));

  const figures = (branchSet: Set<number>): SupportersFigures => {
    const mine = students.filter((s) => branchSet.has(s.branch_id));
    const counted = mine.filter((s) => s.status === "regular" || s.status === "dropout");
    const att = attendance.filter((a) => branchSet.has(a.branch_id));
    const attended = att.reduce((n, a) => n + a.attended, 0);
    const total = att.reduce((n, a) => n + a.total, 0);
    let juzSum = 0, juzN = 0, gained = 0;
    for (const s of mine) {
      const last = at.get(`${s.id}:last`);
      if (!last) continue;
      const reached = completedJuz(last, s.direction);
      if (counted.includes(s)) { juzSum += reached; juzN++; }
      // ما أُكمل في الفترة: من موضعه قبلها، أو من كشفه الأول، وإلا فمن أول أسبوع له فيها. ويشمل من ختم أو غادر بعده.
      const start = at.get(`${s.id}:before`) ?? toRange(s.bu, s.bf, s.bt) ?? at.get(`${s.id}:first`)!;
      gained += Math.max(0, reached - completedJuz(start, s.direction));
    }
    return {
      students: counted.length,
      circles: circles.filter((c) => branchSet.has(c.branch_id)).reduce((n, c) => n + c.n, 0),
      attendanceRate: total ? attended / total : null,
      avgCompletedJuz: juzN ? Math.round((juzSum / juzN) * 10) / 10 : null,
      juzGained: gained,
      khatim: mine.filter((s) => s.finished).length,
    };
  };

  return {
    from, to,
    branches: branches.map((b) => b.name),
    generatedAt: now.toISOString(),
    totals: figures(new Set(ids)),
    perBranch: branches.map((b) => ({ branch: b.name, ...figures(new Set([b.id])) })),
  };
}
