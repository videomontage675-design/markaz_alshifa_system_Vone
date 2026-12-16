// قوائم الطلاب الجاهزة (منقطعون، قد ينقطعون، لا يتقدم حفظهم...)، وأرقام شهر الطالب.
import { missedUnexcused, missedWeek, monthOfWeek, rateOf, STALL_WEEKS, type Fact, type RateKey, type StudentDTO } from "@alshifa/domain";
import { arCount, lowOf } from "./insights";
import { groupBy, type Model } from "./stats";

/** من غاب أسبوعين كاملين متتاليين «قد ينقطع». */
export const RISK_WEEKS = 2;

// ═══ قوائم الطلاب الجاهزة ═════════════════════════════════════════

export type ListKey = "dropout" | "risk" | "stuck" | "noreview" | "absent" | "weak" | "best" | "all";
export interface ListDef { key: ListKey; title: string; about: string; test: (s: StudentDTO) => boolean }

/** كم أسبوعاً مرفوعاً متتالياً غاب كله دون عذر، من الأحدث. */
export function absentStreak(facts: readonly Fact[]): number {
  let n = 0;
  for (let i = facts.length - 1; i >= 0 && missedUnexcused(facts[i]!); i--) n++;
  return n;
}
/** حضر آخر 3 أسابيع مرفوعة، ولم ينتقل إلى سورة أو جزء أبعد. */
export function isStuck(facts: readonly Fact[]): boolean {
  const last = facts.slice(-STALL_WEEKS);
  return last.length === STALL_WEEKS && last.every((f) => !missedWeek(f) && f.advanced === false);
}

export function studentLists(m: Model): ListDef[] {
  const weeks = new Set(m.main?.weeks);
  const all = (s: StudentDTO) => m.byStudent.get(s.id) ?? [];
  const cur = (s: StudentDTO) => all(s).filter((f) => weeks.has(f.week));
  const rate = (k: RateKey, s: StudentDTO) => rateOf(k, cur(s), m.good);
  const lastGrade = (s: StudentDTO) => all(s).filter((f) => !missedWeek(f)).at(-1)?.grade;
  const top = m.boot.grades[0], low = m.boot.grades.at(-1);
  const when = m.main?.phrase ?? "";
  const wks = m.boot.settings.dropout_weeks;
  return [
    { key: "dropout", title: "منقطعون", about: `غابوا ${arCount(wks, { one: "أسبوعاً كاملاً", two: "أسبوعين متتاليين", few: "أسابيع متتالية", many: "أسبوعاً متتالياً" })} أو أكثر دون عذر`, test: (s) => s.status === "dropout" },
    { key: "risk", title: "قد ينقطعون", about: "غابوا آخر أسبوعين كاملين دون عذر", test: (s) => s.status !== "dropout" && absentStreak(all(s)) >= RISK_WEEKS },
    { key: "stuck", title: "يحضرون ولا يتقدّم حفظهم", about: `لم ينتقلوا إلى سورة أو جزء أبعد في آخر ${STALL_WEEKS} أسابيع`, test: (s) => isStuck(all(s)) },
    { key: "noreview", title: "يحفظون ولا يراجعون", about: `تقدّم حفظهم ${when}، وراجعوا نصف الأسابيع أو أقل`, test: (s) => (rate("hifz", s) ?? 0) >= 0.75 && (rate("review", s) ?? 1) <= 0.5 },
    { key: "absent", title: "كثيرو الغياب", about: `حضورهم ${when} أقل من ${Math.round(lowOf(m.boot.settings) * 100)}%`, test: (s) => (rate("attendance", s) ?? 1) < lowOf(m.boot.settings) },
    { key: "weak", title: `تقديرهم ${low?.label ?? "ضعيف"}`, about: "في آخر أسبوع حضروه", test: (s) => low !== undefined && lastGrade(s) === low.code },
    {
      key: "best", title: "متميّزون", about: `${when}: حضور كامل، وتقدّم كل أسبوع، وتقدير ${top?.label ?? ""}`,
      test: (s) => { const f = cur(s); return f.length > 0 && rate("attendance", s) === 1 && rate("hifz", s) === 1 && f.every((x) => x.grade === top?.code); },
    },
    { key: "all", title: "كل الطلاب", about: "المسجلون الآن", test: () => true },
  ];
}

/** أرقام شهر الطالب: «3 من 4» أسابيع. */
export function monthsOf(facts: readonly Pick<Fact, "week" | "meetingDays" | "absenceDays" | "excuseDays" | "advanced" | "reviewed">[]) {
  const by = groupBy([...facts], (f) => monthOfWeek(f.week));
  return [...by].sort(([a], [b]) => String(b).localeCompare(String(a))).map(([month, l]) => {
    const here = l.filter((f) => !missedWeek(f));
    const known = here.filter((f) => f.advanced !== null);
    return {
      month: String(month), attendance: rateOf("attendance", l as Fact[], new Set()),
      advanced: [known.filter((f) => f.advanced).length, known.length] as const,
      reviewed: [here.filter((f) => f.reviewed).length, here.length] as const,
    };
  });
}
