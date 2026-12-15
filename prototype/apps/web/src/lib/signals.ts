// ما يحتاج متابعة في رئيسية الإدارة: كشوف فات موعدها، وحلقة توقف حفظها، وفرع هبط، وطلاب قد ينقطعون.
import { branchLiveIn } from "./live";
import { isCounted, rateOf, STALL_WEEKS, weekLabel } from "@alshifa/domain";
import { arCount, dropOf } from "./insights";
import { parseScope, scopeFacts, type Model } from "./stats";
import { show } from "./stats-answer";
import { studentLists, isStuck, type ListKey } from "./student-lists";

// ═══ ما يحتاج متابعة ══════════════════════════════════════════════

export interface Signal { id: string; title: string; detail: string; path: string; /** القسم الذي يظهر عليه في الرئيسية، وعدده */ section: "uploads" | "stats" | "students" | "dropouts"; count: number }

/** أقل عدد يُقال معه «توقف حفظ نصف الحلقة». */
const MIN_STUCK = 4;
/** تقدّم الحفظ يتذبذب أكثر من الحضور، فلا يُنبَّه إلا على هبوط أكبر. */
const HIFZ_DROP = 0.15;

export function signals(m: Model): Signal[] {
  const out: Signal[] = [];
  const active = m.boot.circles.filter((c) => c.status === "active");
  const counted = m.boot.students.filter((s) => isCounted(s.status));
  const branch = (id: number) => m.boot.branches.find((b) => b.id === id)?.name ?? "";

  // 1) كشوف فات موعدها
  const sent = new Set(m.boot.submissions.filter((s) => s.weekStart === m.dueWeek).map((s) => s.circleId));
  const late = active.filter((c) => !sent.has(c.id) && branchLiveIn(m.boot, c.branchId, m.dueWeek));
  if (late.length) {
    out.push({
      id: "late", section: "uploads", count: late.length, title: arCount(late.length, { one: "كشف واحد لم يُرفع", two: "كشفان لم يُرفعا", few: "كشوف لم تُرفع", many: "كشفاً لم يُرفع" }),
      detail: `${weekLabel(m.dueWeek)}، وقد فات موعده. ${late.length <= 3 ? late.map((c) => `${c.name} في ${branch(c.branchId)}`).join("، ") : `في ${[...new Set(late.map((c) => branch(c.branchId)))].join("، ")}`}.`,
      path: `uploads/${m.dueWeek}`,
    });
  }
  // 2) حلقة توقف حفظ نصفها: لا يظهر في نسبة الحضور
  const stuck = active.map((c) => { const l = counted.filter((s) => s.circleId === c.id); return { c, n: l.filter((s) => isStuck(m.byStudent.get(s.id) ?? [])).length, of: l.length }; })
    .filter((x) => x.n >= MIN_STUCK && x.n >= x.of / 2).sort((a, b) => b.n / b.of - a.n / a.of);
  for (const x of stuck.slice(0, 3)) {
    out.push({ id: `stuck-${x.c.id}`, section: "stats", count: 1, title: `${x.c.name}: توقف حفظ نصفها أو أكثر`, detail: `فرع ${branch(x.c.branchId)}. ${x.n} من ${x.of} حضروا ولم يتقدّم حفظهم منذ ${STALL_WEEKS} أسابيع.`, path: `students/stuck/c${x.c.id}` });
  }
  // 3) فرع هبط حضوره أو حفظه
  const p = m.main;
  if (p?.previous) {
    for (const b of m.boot.branches) {
      const sc = parseScope(m, `b${b.id}`);
      for (const [k, name, limit] of [["attendance", "حضور", dropOf(m.boot.settings)], ["hifz", "تقدّم الحفظ في", HIFZ_DROP]] as const) {
        const now = rateOf(k, scopeFacts(m, sc, p.weeks), m.good), old = rateOf(k, scopeFacts(m, sc, p.previous.weeks), m.good);
        if (now === null || old === null || Math.round(old * 100) - Math.round(now * 100) < Math.round(limit * 100)) continue;
        out.push({ id: `drop-${k}-${b.id}`, section: "stats", count: 1, title: `هبط ${name} فرع ${b.name}`, detail: `${show(k, now)} ${p.phrase}، وكان ${show(k, old)} في ${p.previous.label}.`, path: `stats/${k}/b${b.id}/${p.key}` });
      }
    }
  }
  // 4) الطلاب
  const lists = studentLists(m);
  const count = (k: ListKey) => counted.filter(lists.find((l) => l.key === k)!.test).length;
  const risk = count("risk"), gone = count("dropout");
  if (risk) out.push({ id: "risk", section: "students", count: risk, title: arCount(risk, { one: "طالب واحد قد ينقطع", two: "طالبان قد ينقطعان", few: "طلاب قد ينقطعون", many: "طالباً قد ينقطعون" }), detail: "غياب كامل دون عذر في آخر أسبوعين. الاتصال الآن أسهل من إعادتهم لاحقاً.", path: "students/risk" });
  if (gone) out.push({ id: "dropout", section: "dropouts", count: gone, title: arCount(gone, { one: "طالب واحد منقطع", two: "طالبان منقطعان", few: "طلاب منقطعون", many: "طالباً منقطعاً" }), detail: lists[0]!.about + ".", path: "students/dropout" });
  return out;
}
