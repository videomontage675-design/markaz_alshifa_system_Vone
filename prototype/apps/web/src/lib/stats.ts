// إحصاء الإدارة: نموذج الأسابيع المرفوعة، وفتراته، ونطاقه (الكل، فرع، حلقة). منه تُحسب الإجابة والقوائم والتنبيهات.
// دوال صرفة بلا واجهة، لتُختبر وحدها. كل عتبة هنا [افتراض] يُؤكَّد مع المديرة في التجربة.
import {
  currentMonth, isCounted, isSaturday, previousWeeks, weeksBetween, latestDueWeek, monthLabel, monthOfWeek, previousMonth,
  todayAtCenter, weekLabel, weeksOfMonth, type Bootstrap, type CircleDTO, type Fact, type RateKey, type StudentDTO,
} from "@alshifa/domain";


export type Measure = RateKey | "count" | "age";
export type PeriodKey = "week" | "now" | "month" | "quarter" | "custom";
export type By = "branch" | "circle" | "gender" | "student";
/** all، أو b3 (فرع)، أو c12 (حلقة) */
export type ScopeKey = string;

export interface Period {
  key: PeriodKey;
  /** في القائمة: «نوفمبر» */
  label: string;
  /** في الجملة: «في نوفمبر» */
  phrase: string;
  weeks: string[];
  previous: { label: string; weeks: string[] } | null;
  /** للفترة المختارة: «من السبت … إلى الأربعاء …» */
  span?: string;
}

/** الفترة في التقرير المطبوع، بسنتها: «نوفمبر 2026». الشاشة تكتفي بالشهر، والورقة تُحفظ سنوات. */
export function periodTitle({ key, label, weeks, span }: Period): string {
  if (span) return `${label}: ${span}`;
  const first = weeks[0], last = weeks.at(-1);
  if (!first || !last) return label;
  if (key === "week") return label; // التاريخ الرقمي يحمل السنة
  const from = monthLabel(monthOfWeek(first)), to = monthLabel(monthOfWeek(last));
  if (key === "now") return `${to} حتى الآن`;
  return from === to ? to : `من ${from} إلى ${to}`;
}

export interface Model {
  boot: Bootstrap;
  facts: Fact[];
  /** حقائق كل طالب، الأقدم أولاً */
  byStudent: Map<number, Fact[]>;
  students: Map<number, StudentDTO>;
  circles: Map<number, CircleDTO>;
  good: Set<string>;
  periods: Period[];
  /** الفترة التي تُبنى عليها القوائم والرئيسية: آخر شهر مكتمل، أو ما توفّر */
  main: Period | null;
  /** آخر ثلاثة أشهر مكتملة فيها بيانات، الأقدم أولاً */
  months: string[];
  dueWeek: string;
  year: number;
}

export const shortMonth = (m: string) => monthLabel(m).replace(/ \d+$/, "");

// ═══ فترة يختارها المستخدم (R25) ═════════════════════════════════════

/** مفتاح الفترة في الرابط: r20261003.20261212 (لا شرطة فيه، فلا يختلط بأجزاء الرابط). */
export const rangeKey = (weeks: readonly string[]) => `r${weeks[0]!.replaceAll("-", "")}.${weeks.at(-1)!.replaceAll("-", "")}`;
export function parseRangeKey(k: string | undefined): string[] | null {
  const x = /^r(\d{4})(\d{2})(\d{2})\.(\d{4})(\d{2})(\d{2})$/.exec(k ?? "");
  if (!x) return null;
  const from = `${x[1]}-${x[2]}-${x[3]}`, to = `${x[4]}-${x[5]}-${x[6]}`;
  return isSaturday(from) && isSaturday(to) && from <= to ? weeksBetween(from, to) : null;
}

/** النموذج على فترة مختارة: فترة واحدة هي الأساس، ومقارنتها بما قبلها بطولها، وأشهرها للتغيّر من شهر إلى شهر. */
export function withRange(m: Model, weeks: string[], name: string, span: string): Model {
  const prev = previousWeeks(weeks);
  const inPrev = new Set(prev), inMain = new Set(weeks);
  const period: Period = {
    key: "custom", label: name, phrase: "في هذه الفترة", span, weeks,
    previous: m.facts.some((f) => inPrev.has(f.week)) ? { label: "الفترة السابقة", weeks: prev } : null,
  };
  const months = [...new Set(weeks.map(monthOfWeek))].filter((x) => m.facts.some((f) => inMain.has(f.week) && monthOfWeek(f.week) === x));
  return { ...m, periods: [period], main: period, months };
}

export function buildModel(boot: Bootstrap, facts: Fact[], now = new Date()): Model {
  const dueWeek = latestDueWeek(boot.settings.upload_deadline, now);
  const uploaded = new Set(facts.map((f) => f.week));
  const has = (weeks: string[]) => weeks.some((w) => uploaded.has(w));
  const cur = currentMonth(now);
  const past = [previousMonth(cur)];
  while (past.length < 4) past.push(previousMonth(past.at(-1)!));
  const months = past.slice(0, 3).filter((m) => has(weeksOfMonth(m))).reverse();
  const prevOf = (m: string) => ({ label: shortMonth(m), weeks: weeksOfMonth(m) });
  const soFar = weeksOfMonth(cur).filter((w) => w <= dueWeek);
  const before = [...uploaded].filter((w) => w < dueWeek).sort().at(-1);

  const candidates: Period[] = [
    { key: "week", label: weekLabel(dueWeek), phrase: `في ${weekLabel(dueWeek)}`, weeks: [dueWeek], previous: before ? { label: weekLabel(before), weeks: [before] } : null },
    { key: "now", label: `${shortMonth(cur)} حتى الآن`, phrase: `في ${shortMonth(cur)} حتى الآن`, weeks: soFar, previous: prevOf(past[0]!) },
    { key: "month", label: shortMonth(past[0]!), phrase: `في ${shortMonth(past[0]!)}`, weeks: weeksOfMonth(past[0]!), previous: prevOf(past[1]!) },
    ...(months.length > 1 ? [{
      key: "quarter" as const, label: `من ${shortMonth(months[0]!)} إلى ${shortMonth(months.at(-1)!)}`, phrase: `من ${shortMonth(months[0]!)} إلى ${shortMonth(months.at(-1)!)}`,
      weeks: months.flatMap(weeksOfMonth), previous: null,
    }] : []),
  ];
  const periods = candidates.filter((p) => has(p.weeks)).map((p) => ({ ...p, previous: p.previous && has(p.previous.weeks) ? p.previous : null }));

  const byStudent = new Map<number, Fact[]>();
  for (const f of facts) {
    const l = byStudent.get(f.studentId);
    if (l) l.push(f); else byStudent.set(f.studentId, [f]);
  }
  for (const l of byStudent.values()) l.sort((a, b) => a.week.localeCompare(b.week));
  return {
    boot, facts, byStudent, months, dueWeek, periods,
    main: periods.find((p) => p.key === "month") ?? periods.find((p) => p.key === "now") ?? periods[0] ?? null,
    students: new Map(boot.students.map((s) => [s.id, s])),
    circles: new Map(boot.circles.map((c) => [c.id, c])),
    // «جيد فأعلى»: النصف الأعلى من سلّم التقدير
    good: new Set(boot.grades.slice(0, Math.ceil(boot.grades.length / 2)).map((g) => g.code)),
    year: Number(todayAtCenter(now).slice(0, 4)),
  };
}

// ═══ النطاق ═══════════════════════════════════════════════════════

export interface Scope { key: ScopeKey; branchId: number | null; circle: CircleDTO | null; name: string }

export function parseScope(m: Model, key: string | undefined): Scope {
  const id = Number(key?.slice(1));
  const circle = key?.[0] === "c" ? m.circles.get(id) : undefined;
  if (circle) return { key: key!, branchId: circle.branchId, circle, name: circle.name };
  const branch = key?.[0] === "b" ? m.boot.branches.find((b) => b.id === id) : undefined;
  return branch ? { key: key!, branchId: branch.id, circle: null, name: `فرع ${branch.name}` } : { key: "all", branchId: null, circle: null, name: "المركز" };
}
export const inScope = (m: Model, s: Scope, circleId: number) =>
  s.circle ? circleId === s.circle.id : s.branchId === null || m.circles.get(circleId)?.branchId === s.branchId;

export const scopeFacts = (m: Model, s: Scope, weeks: readonly string[]) => {
  const w = new Set(weeks);
  return m.facts.filter((f) => w.has(f.week) && inScope(m, s, f.circleId));
};
/** المسجلون الآن: المنتظم والمنقطع (R18). */
export const enrolled = (m: Model, s: Scope) => m.boot.students.filter((x) => isCounted(x.status) && inScope(m, s, x.circleId));

/** تجميع بمفتاح، بترتيب أول ظهور. */
export const groupBy = <T>(list: T[], key: (x: T) => string | number | undefined) => {
  const out = new Map<string | number, T[]>();
  for (const x of list) {
    const k = key(x);
    if (k === undefined) continue;
    const l = out.get(k);
    if (l) l.push(x); else out.set(k, [x]);
  }
  return out;
};
