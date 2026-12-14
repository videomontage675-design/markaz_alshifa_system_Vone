// إحصاء الإدارة: النسب والمقارنة والتوزيع وقوائم الطلاب، كلها من حقائق الأسابيع المرفوعة (packages/domain/insights).
// دوال صرفة بلا واجهة، لتُختبر وحدها. كل عتبة هنا [افتراض] يُؤكَّد مع المديرة في التجربة.
import { branchLiveIn } from "./live";
import {
  currentMonth, isCounted, isSaturday, previousWeeks, weeksBetween, latestDueWeek, missedUnexcused, missedWeek, monthLabel, monthOfWeek, previousMonth, rateOf, STALL_WEEKS,
  todayAtCenter, weekLabel, weeksOfMonth,
  type Bootstrap, type CircleDTO, type Fact, type RateKey, type StudentDTO,
} from "@alshifa/domain";
import { arCount, dropOf, lowOf } from "./insights";

/** من غاب أسبوعين كاملين متتاليين «قد ينقطع». */
export const RISK_WEEKS = 2;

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
const inScope = (m: Model, s: Scope, circleId: number) =>
  s.circle ? circleId === s.circle.id : s.branchId === null || m.circles.get(circleId)?.branchId === s.branchId;

export const scopeFacts = (m: Model, s: Scope, weeks: readonly string[]) => {
  const w = new Set(weeks);
  return m.facts.filter((f) => w.has(f.week) && inScope(m, s, f.circleId));
};
/** المسجلون الآن: المنتظم والمنقطع (R18). */
export const enrolled = (m: Model, s: Scope) => m.boot.students.filter((x) => isCounted(x.status) && inScope(m, s, x.circleId));

// ═══ المقياس ══════════════════════════════════════════════════════

export interface MeasureDef { key: Measure; label: string; title: string; unit: "%" | "" | "سنة"; about: string; fixed?: boolean }

export function measures(m: Model): MeasureDef[] {
  const lowest = m.boot.grades.filter((g) => m.good.has(g.code)).at(-1)?.label ?? "جيد";
  return [
    { key: "attendance", label: "الحضور", title: "الحضور", unit: "%", about: "أيام الحضور من كل أيام الحلقات. والغياب بعذر لا يُحسب حضوراً." },
    { key: "hifz", label: "الحفظ", title: "تقدّم الحفظ", unit: "%", about: "نسبة من وصلوا في الأسبوع إلى سورة أو جزء أبعد. ومن يحفظ سورة طويلة قد لا يظهر تقدّمه كل أسبوع." },
    { key: "review", label: "المراجعة", title: "المراجعة", unit: "%", about: "نسبة من راجعوا في الأسبوع. ومن غاب الأسبوع كله لا يُحسب." },
    { key: "grade", label: "التقدير", title: `تقدير «${lowest}» فأعلى`, unit: "%", about: `نسبة تقدير «${lowest}» فأعلى من كل التقديرات. ومن غاب الأسبوع كله لا يُحسب.` },
    { key: "count", label: "الأعداد", title: "عدد الطلاب", unit: "", about: "الطلاب والطالبات المسجلون الآن.", fixed: true },
    { key: "age", label: "الأعمار", title: "العمر", unit: "سنة", about: "تقريبي، من سنة الميلاد. ويُحسب من سُجّلت سنة ميلادهم فقط.", fixed: true },
  ];
}

export interface Group { key: string; label: string; sub?: string; full: string; link: "scope" | "student" | null; value: number | null }

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const valueOf = (m: Model, k: Measure, facts: Fact[], students: StudentDTO[]): number | null =>
  k === "count" ? students.length
    : k === "age" ? mean(students.filter((s) => s.birthYear).map((s) => m.year - s.birthYear!))
      : rateOf(k, facts, m.good);

/** للعرض: 0.873 ← «87%». */
export const show = (k: Measure, v: number | null): string =>
  v === null ? "لا بيانات" : k === "count" ? String(Math.round(v))
    : k === "age" ? arCount(Math.round(v), { one: "سنة واحدة", two: "سنتان", few: "سنوات", many: "سنة" }) : `${Math.round(v * 100)}%`;
/** القيمة بالدقة المعروضة، للمقارنة والترتيب كما تراهما المديرة. */
const shown = (k: Measure, v: number) => (k === "count" || k === "age" ? Math.round(v) : Math.round(v * 100));

const groupBy = <T>(list: T[], key: (x: T) => string | number | undefined) => {
  const out = new Map<string | number, T[]>();
  for (const x of list) {
    const k = key(x);
    if (k === undefined) continue;
    const l = out.get(k);
    if (l) l.push(x); else out.set(k, [x]);
  }
  return out;
};

function groups(m: Model, k: Measure, scope: Scope, by: By, facts: Fact[], students: StudentDTO[]): Group[] {
  const teacher = (c: CircleDTO) => m.boot.teachers.find((t) => t.id === c.teacherId)?.fullName ?? "";
  const branch = (id: number) => m.boot.branches.find((b) => b.id === id)?.name ?? "";
  const make = <T extends string | number>(fKey: (f: Fact) => T | undefined, sKey: (s: StudentDTO) => T | undefined, ids: T[],
    info: (id: T) => Omit<Group, "value" | "key"> & { key: string }): Group[] => {
    const f = groupBy(facts, fKey), s = groupBy(students, sKey);
    return ids.map((id) => ({ ...info(id), value: valueOf(m, k, f.get(id) ?? [], s.get(id) ?? []) }));
  };
  const branchOf = (circleId: number) => m.circles.get(circleId)?.branchId;
  if (by === "student") {
    const ids = [...new Set([...students.map((s) => s.id), ...facts.map((f) => f.studentId)])];
    return make((f) => f.studentId, (s) => s.id, ids, (id) => {
      const name = m.students.get(id)?.fullName ?? `رقم ${id}`;
      return { key: String(id), label: name, full: name, link: "student" };
    });
  }
  if (by === "gender") {
    return make((f) => m.circles.get(f.circleId)?.gender, (s) => m.circles.get(s.circleId)?.gender, ["male", "female"],
      (g) => { const t = g === "male" ? "البنون" : "البنات"; return { key: g, label: t, full: t, link: null }; });
  }
  if (by === "circle") {
    const used = new Set([...facts.map((f) => f.circleId), ...students.map((s) => s.circleId)]);
    return make((f) => f.circleId, (s) => s.circleId, m.boot.circles.filter((c) => inScope(m, scope, c.id) && (c.status === "active" || used.has(c.id))).map((c) => c.id), (id) => {
      const c = m.circles.get(id)!;
      return { key: `c${id}`, label: c.name, sub: scope.branchId === null ? `${branch(c.branchId)}، ${teacher(c)}` : teacher(c), link: "scope",
        full: scope.branchId === null ? `${c.name} في ${branch(c.branchId)}` : c.name };
    });
  }
  return make((f) => branchOf(f.circleId), (s) => branchOf(s.circleId), m.boot.branches.filter((b) => b.status === "active").map((b) => b.id),
    (id) => ({ key: `b${id}`, label: branch(id), full: `فرع ${branch(id)}`, link: "scope" }));
}

// ═══ التوزيع: كم طالباً في كل درجة؟ ═══════════════════════════════

/** id: ترتيبها الثابت، فيبقى رابطها صالحاً حين تخلو شريحة قبلها */
export interface Bucket { id: number; label: string; ids: number[] }

function buckets(m: Model, k: Measure, weeks: number, facts: Fact[], students: StudentDTO[]): Bucket[] {
  const out = (defs: [string, number[]][], keepEmpty = defs.length) =>
    defs.map(([label, ids], id) => ({ id, label, ids })).filter((b) => b.id < keepEmpty || b.ids.length > 0);
  if (k === "count") {
    return out([["بنون", students.filter((s) => s.gender === "male").map((s) => s.id)], ["بنات", students.filter((s) => s.gender === "female").map((s) => s.id)]]);
  }
  if (k === "age") {
    const age = (from: number, to: number) => students.filter((s) => s.birthYear && m.year - s.birthYear >= from && m.year - s.birthYear <= to).map((s) => s.id);
    return out([["أقل من 10 سنوات", age(0, 9)], ["من 10 إلى 12", age(10, 12)], ["13 سنة فأكثر", age(13, 200)], ["لم تُسجَّل سنة الميلاد", students.filter((s) => !s.birthYear).map((s) => s.id)]], 3);
  }
  const each = [...groupBy(facts, (f) => f.studentId)] as [number, Fact[]][];
  if (k === "grade") {
    const last = new Map(each.map(([id, l]) => [id, l.filter((f) => !missedWeek(f)).sort((a, b) => a.week.localeCompare(b.week)).at(-1)?.grade]));
    const of = (code?: string) => each.filter(([id]) => last.get(id) === code).map(([id]) => id);
    const known = new Set(m.boot.grades.map((g) => g.code));
    const old = [...new Set(last.values())].filter((g): g is string => g !== undefined && !known.has(g));
    return out([...m.boot.grades.map((g): [string, number[]] => [g.label, of(g.code)]), ["تقدير لم يعد مستعملاً", old.flatMap((g) => of(g))], ["غابوا كل الفترة", of(undefined)]], known.size);
  }
  const rate = new Map(each.map(([id, l]) => { const v = rateOf(k, l, m.good); return [id, v === null ? null : Math.round(v * 100)]; }));
  const pick = (test: (v: number | null) => boolean) => [...rate].filter(([, v]) => test(v)).map(([id]) => id);
  const num = (test: (v: number) => boolean) => pick((v) => v !== null && test(v));
  if (k === "attendance") return out([["90% فأكثر", num((v) => v >= 90)], ["من 75% إلى 89%", num((v) => v >= 75 && v < 90)], ["أقل من 75%", num((v) => v < 75)]]);
  const many = weeks > 1;
  const [all, none] = k === "hifz" ? [many ? "تقدّموا كل أسبوع" : "تقدّموا", "لم يتقدّموا"] : [many ? "راجعوا كل أسبوع" : "راجعوا", "لم يراجعوا"];
  return out([
    [all, num((v) => v === 100)],
    ...(many ? [["نصف الأسابيع فأكثر", num((v) => v >= 50 && v < 100)], ["أقل من النصف", num((v) => v > 0 && v < 50)]] as [string, number[]][] : []),
    [none, num((v) => v === 0)],
    [k === "hifz" ? "غابوا، أو لا أسبوع سابق لهم" : "غابوا كل الفترة", pick((v) => v === null)],
  ], many ? 4 : 2);
}

// ═══ الإجابة كاملة لسؤال واحد ═════════════════════════════════════

export interface Answer {
  def: MeasureDef;
  scope: Scope;
  period: Period | null;
  by: By;
  byOptions: By[];
  value: number | null;
  previous: number | null;
  text: string;
  highest: Group | null;
  lowest: Group | null;
  average: number | null;
  rows: Group[];
  buckets: Bucket[];
  /** عدد من في التوزيع */
  people: number;
  trend: { label: string; value: number | null }[];
  median: number | null;
  spread: string | null;
  missingSheets: number;
}

export function circlesPhrase(n: number) {
  return arCount(n, { one: "حلقة واحدة", two: "حلقتين", few: "حلقات", many: "حلقة" });
}
export const studentsPhrase = (n: number) =>
  n === 0 ? "لا أحد" : arCount(n, { one: "طالب واحد", two: "طالبان", few: "طلاب", many: "طالباً" });

export function answer(m: Model, measure: string | undefined, scopeKey: string | undefined, periodKey: string | undefined, byKey: string | undefined): Answer {
  const defs = measures(m);
  const def = defs.find((d) => d.key === measure) ?? defs[0]!;
  const k = def.key;
  const scope = parseScope(m, scopeKey);
  const period = def.fixed ? null : m.periods.find((p) => p.key === periodKey) ?? m.main;
  const byOptions: By[] = scope.circle ? ["student"] : scope.branchId !== null ? ["circle", "gender"] : ["branch", "circle", "gender"];
  const by = byOptions.find((b) => b === byKey) ?? byOptions[0]!;

  const facts = period ? scopeFacts(m, scope, period.weeks) : [];
  const students = enrolled(m, scope);
  const value = valueOf(m, k, facts, students);
  const previous = period?.previous ? valueOf(m, k, scopeFacts(m, scope, period.previous.weeks), students) : null;

  const all = groups(m, k, scope, by, facts, students);
  const up = (a: Group, b: Group) => (a.value === null ? 1 : 0) - (b.value === null ? 1 : 0) || (a.value ?? 0) - (b.value ?? 0) || a.label.localeCompare(b.label, "ar");
  const rows = [...all].sort((a, b) => (k === "count" ? up(b, a) : up(a, b)));
  const known = [...all].filter((g) => g.value !== null).sort(up);
  const lowest = known[0] ?? null, highest = known.at(-1) ?? null;
  const same = !lowest || shown(k, highest!.value!) === shown(k, lowest.value!);

  let text: string;
  if (k === "count") {
    const n = new Set(students.map((s) => s.circleId)).size;
    text = `في ${scope.name} ${students.length ? studentsPhrase(students.length) : "صفر من الطلاب"}${scope.circle || !n ? "" : ` في ${circlesPhrase(n)}. متوسط الحلقة الواحدة ${Math.round(students.length / n)}`}.`;
  } else if (value === null) {
    text = k === "age" ? `لم تُسجَّل سنوات الميلاد في ${scope.name}.` : `لا كشوف مرفوعة تكفي لحساب ${def.title} في ${scope.name}${period ? ` ${period.phrase}` : ""}.`;
  } else {
    const lead = k === "age" ? "متوسط العمر" : k === "attendance" ? "متوسط الحضور" : `نسبة ${def.title}`;
    const cmp = previous === null ? "" : shown(k, previous) === shown(k, value) ? `، كما في ${period!.previous!.label}` : `، بعد ${show(k, previous)} في ${period!.previous!.label}`;
    text = `${lead} في ${scope.name}${period ? ` ${period.phrase}` : ""} ${show(k, value)}${cmp}.`;
  }
  if (by === "gender" && known.length === 2) text += ` البنون ${show(k, all[0]!.value)}، والبنات ${show(k, all[1]!.value)}.`;
  else if (by !== "student" && by !== "gender" && !same) {
    const [a, b] = k === "count" ? ["الأكبر", "الأصغر"] : ["الأعلى", "الأقل"];
    text += ` ${a} ${highest!.full} (${show(k, highest!.value)})، و${b} ${lowest!.full} (${show(k, lowest!.value)}).`;
  }

  const b = buckets(m, k, period?.weeks.filter((w) => facts.some((f) => f.week === w)).length ?? 0, facts, students);
  const mid = known.length ? (known[(known.length - 1) >> 1]!.value! + known[known.length >> 1]!.value!) / 2 : null;
  const diff = known.length ? shown(k, highest!.value!) - shown(k, lowest!.value!) : 0;
  const sheets = new Set(facts.map((f) => `${f.circleId}:${f.week}`));
  const taught = new Set(students.map((s) => s.circleId));
  return {
    def, scope, period, by, byOptions, value, previous, text, highest, lowest, rows, buckets: b,
    average: k === "count" ? mean(known.map((g) => g.value!)) : value,
    people: b.reduce((n, x) => n + x.ids.length, 0),
    trend: def.fixed ? [] : m.months.map((x) => ({ label: shortMonth(x), value: valueOf(m, k, scopeFacts(m, scope, weeksOfMonth(x).filter((w) => !period?.span || period.weeks.includes(w))), []) })),
    median: mid,
    spread: !known.length ? null : def.unit === "%" ? arCount(diff, { one: "نقطة واحدة", two: "نقطتان", few: "نقاط", many: "نقطة" }) : show(k, diff),
    missingSheets: period ? m.boot.circles.filter((c) => c.status === "active" && taught.has(c.id))
      .reduce((n, c) => n + period.weeks.filter((w) => w <= m.dueWeek && branchLiveIn(m.boot, c.branchId, w) && !sheets.has(`${c.id}:${w}`)).length, 0) : 0,
  };
}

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
