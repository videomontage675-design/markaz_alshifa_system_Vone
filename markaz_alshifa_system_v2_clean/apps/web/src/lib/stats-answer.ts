// الإجابة عن سؤال واحد (R25): مقياس، في نطاق، لفترة، مقسوماً بالفرع أو الحلقة أو الجنس أو الطالب، مع التوزيع ونص يُقرأ.
import { branchLiveIn } from "./live";
import { missedWeek, rateOf, weeksOfMonth, type CircleDTO, type Fact, type StudentDTO } from "@alshifa/domain";
import { arCount } from "./insights";
import { enrolled, groupBy, inScope, parseScope, scopeFacts, shortMonth, type By, type Measure, type Model, type Period, type Scope } from "./stats";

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
  if (k === "attendance") return out([["\u206690%\u2069 فأكثر", num((v) => v >= 90)], ["من \u206675%\u2069 إلى \u206689%\u2069", num((v) => v >= 75 && v < 90)], ["أقل من \u206675%\u2069", num((v) => v < 75)]]);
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
