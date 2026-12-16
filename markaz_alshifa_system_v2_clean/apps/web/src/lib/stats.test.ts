import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_SETTINGS, type Bootstrap, type Fact, type StudentDTO } from "@alshifa/domain";
import { absentStreak, isStuck, monthsOf, studentLists, type ListKey } from "./student-lists";
import { answer } from "./stats-answer";
import { buildModel, periodTitle } from "./stats";
import { signals } from "./signals";

// الآن: الاثنين 7 ديسمبر 2026. آخر أسبوع حلّ موعده 28 نوفمبر، وآخر شهر مكتمل نوفمبر.
const NOW = new Date("2026-12-07T09:00:00Z");
const NOV = ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"];
const OCT = ["2026-10-03", "2026-10-10", "2026-10-17", "2026-10-24", "2026-10-31"];

const st = (id: number, circleId: number, p: Partial<StudentDTO> = {}): StudentDTO => ({
  id, fullName: `طالب ${id}`, gender: circleId === 2 ? "female" : "male", birthYear: 2015, circleId, guardianPhone: null, enrolledOn: "2026-09-01",
  status: "regular", direction: "backward", notebookOrder: id, baseline: null, ...p,
});
const circle = (id: number, branchId: number) => ({ id, branchId, teacherId: 1, name: `حلقة ${id}`, gender: id === 2 ? "female" : "male", meetingDays: 4, status: "active" });
const boot = (students: StudentDTO[], weeks = [...OCT, ...NOV]): Bootstrap => ({
  branches: [{ id: 1, name: "عناقب", status: "active", liveFrom: "2026-01-03", officialAt: null }, { id: 2, name: "الوادي", status: "active", liveFrom: "2026-01-03", officialAt: null }],
  circles: [circle(1, 1), circle(2, 1), circle(3, 2)], teachers: [{ id: 1, fullName: "الأستاذ علي" }], students,
  grades: [{ code: "a", label: "جيد جداً" }, { code: "b", label: "جيد" }, { code: "c", label: "متوسط" }, { code: "d", label: "ضعيف" }],
  settings: { dropout_weeks: 4, upload_deadline: { weekday: 4, time: "20:00" }, default_direction: "backward", ...DEFAULT_TIME_SETTINGS },
  submissions: [1, 2, 3].flatMap((circleId) => weeks.map((weekStart) => ({ circleId, weekStart }))), records: [],
} as unknown as Bootstrap);
const fact = (studentId: number, circleId: number, week: string, p: Partial<Fact> = {}): Fact => ({
  studentId, circleId, week, meetingDays: 4, absenceDays: 0, excuseDays: 0, advanced: true, reviewed: true, grade: "a", ...p,
});
const every = (id: number, c: number, weeks: string[], p: Partial<Fact> = {}) => weeks.map((w) => fact(id, c, w, p));

describe("الفترات", () => {
  it("الشهر الأخير المكتمل هو الأصل، ويُخفى ما لا بيانات فيه", () => {
    const m = buildModel(boot([st(1, 1)]), every(1, 1, [...OCT, ...NOV]), NOW);
    expect(m.periods.map((p) => p.key)).toEqual(["week", "month", "quarter"]);
    expect(m.main).toMatchObject({ key: "month", label: "نوفمبر", previous: { label: "أكتوبر" } });
    expect(m.months).toEqual(["2026-10", "2026-11"]);
  });
  it("قاعدة بلا كشوف لا تكسر شيئاً", () => {
    const m = buildModel(boot([st(1, 1)], []), [], NOW);
    expect(m.main).toBeNull();
    expect(answer(m, "attendance", "all", undefined, undefined)).toMatchObject({ value: null, people: 0, lowest: null });
    expect(answer(m, "count", "all", undefined, undefined).text).toContain("طالب واحد");
    expect(studentLists(m).find((l) => l.key === "absent")!.test(st(1, 1))).toBe(false);
  });
});

describe("عنوان الفترة في الورقة", () => {
  const title = (key: "week" | "now" | "month" | "quarter", label: string, weeks: string[]) => periodTitle({ key, label, phrase: "", weeks, previous: null });
  it("يحمل السنة دائماً", () => {
    expect(title("week", "أسبوع 28/11/2026", ["2026-11-28"])).toBe("أسبوع 28/11/2026");
    expect(title("month", "نوفمبر", ["2026-11-07", "2026-11-14"])).toBe("نوفمبر 2026");
    expect(title("now", "ديسمبر حتى الآن", ["2026-12-05"])).toBe("ديسمبر 2026 حتى الآن");
    expect(title("quarter", "من نوفمبر إلى يناير", ["2026-11-07", "2027-01-09"])).toBe("من نوفمبر 2026 إلى يناير 2027");
  });
});

describe("الإجابة", () => {
  const students = [st(1, 1), st(2, 2), st(3, 3, { birthYear: null }), st(4, 3, { status: "left" })];
  const m = buildModel(boot(students), [
    ...every(1, 1, NOV), ...every(2, 2, NOV, { absenceDays: 2 }), ...every(3, 3, NOV, { absenceDays: 1, advanced: false }),
    ...every(1, 1, OCT, { absenceDays: 1 }), ...every(2, 2, OCT, { absenceDays: 1 }), ...every(3, 3, OCT, { absenceDays: 1 }),
  ], NOW);

  it("المتوسط والأعلى والأقل والمقارنة بالشهر السابق", () => {
    const a = answer(m, "attendance", "all", "month", "branch");
    expect(a.value).toBeCloseTo(0.75);
    expect(a.rows.map((r) => [r.key, r.value])).toEqual([["b2", 0.75], ["b1", 0.75]]);
    expect(a.text).toBe("متوسط الحضور في المركز في نوفمبر 75%، كما في أكتوبر.");
    const c = answer(m, "attendance", "all", "month", "circle");
    expect(c.text).toContain("الأعلى حلقة 1 في عناقب (100%)، والأقل حلقة 2 في عناقب (50%)");
    expect(c).toMatchObject({ median: 0.75, spread: "50 نقطة", missingSheets: 0 });
    expect(a.trend.map((t) => t.label)).toEqual(["أكتوبر", "نوفمبر"]);
  });
  it("النزول إلى فرع ثم حلقة، والمفتاح الغريب يعود إلى المركز", () => {
    expect(answer(m, "attendance", "b1", "month", "branch")).toMatchObject({ by: "circle", scope: { name: "فرع عناقب" } });
    expect(answer(m, "hifz", "c3", "month", undefined)).toMatchObject({ by: "student", value: 0, rows: [{ key: "3", link: "student" }] });
    expect(answer(m, "x", "b99", "y", "z")).toMatchObject({ def: { key: "attendance" }, scope: { key: "all" }, period: { key: "month" }, by: "branch" });
  });
  it("البنون والبنات بحسب الحلقة", () => {
    expect(answer(m, "attendance", "all", "month", "gender").text).toMatch(/البنون 88%، والبنات 50%/);
  });
  it("الأعداد والأعمار: المسجلون الآن فقط، ولا عمر لمن لم تُسجَّل سنته", () => {
    expect(answer(m, "count", "all", undefined, "branch")).toMatchObject({ value: 3, period: null, text: expect.stringContaining("3 طلاب في 3 حلقات") });
    const age = answer(m, "age", "all", undefined, "branch");
    expect(age.value).toBe(11);
    expect(age.rows.at(-1)).toMatchObject({ key: "b2", value: null });
    expect(age.buckets.map((b) => b.ids.length)).toEqual([0, 2, 0, 1]);
  });
  it("التوزيع يجمع كل من له كشف مرة واحدة", () => {
    for (const k of ["attendance", "hifz", "review", "grade"]) {
      const a = answer(m, k, "all", "month", "branch");
      expect(a.buckets.flatMap((b) => b.ids).sort()).toEqual([1, 2, 3]);
    }
    expect(answer(m, "attendance", "all", "month", "branch").buckets.map((b) => b.ids)).toEqual([[1], [3], [2]]);
  });
  it("الكشوف الناقصة تُعدّ حتى آخر أسبوع حلّ موعده", () => {
    const n = buildModel(boot(students), [...every(1, 1, NOV.slice(0, 3)), ...every(2, 2, NOV), ...every(3, 3, NOV)], NOW);
    expect(answer(n, "attendance", "all", "month", "branch").missingSheets).toBe(1);
  });
});

describe("قوائم الطلاب", () => {
  const away = { absenceDays: 4, advanced: false, reviewed: false };
  const students = [1, 2, 3, 4, 5, 6, 7].map((i) => st(i, 1, i === 1 ? { status: "dropout" } : {}));
  const m = buildModel(boot(students), [
    ...every(1, 1, NOV, away),
    ...every(2, 1, NOV.slice(0, 2)), ...every(2, 1, NOV.slice(2), away),
    ...every(3, 1, NOV, { advanced: false, grade: "b" }),
    ...every(4, 1, NOV, { reviewed: false, grade: "b" }),
    ...every(5, 1, NOV, { grade: "d" }),
    ...every(6, 1, NOV),
    ...every(7, 1, NOV.slice(0, 2), { grade: "b" }), ...every(7, 1, NOV.slice(2), { absenceDays: 2, excuseDays: 2, grade: "b" }),
  ], NOW);
  const ids = (k: ListKey) => students.filter(studentLists(m).find((l) => l.key === k)!.test).map((s) => s.id);
  it("كل طالب في قائمته", () => {
    expect(ids("dropout")).toEqual([1]);
    expect(ids("risk")).toEqual([2]); // والسابع غاب بعذر
    expect(ids("stuck")).toEqual([3]);
    expect(ids("noreview")).toEqual([4]);
    expect(ids("absent")).toEqual([1, 2, 7]);
    expect(ids("weak")).toEqual([5]);
    expect(ids("best")).toEqual([6]);
    expect(ids("all")).toHaveLength(7);
  });
  it("من غاب لا يُقال توقف حفظه، ومن لا يكفي تاريخه كذلك", () => {
    expect(isStuck(every(1, 1, NOV, away))).toBe(false);
    expect(isStuck(every(1, 1, NOV.slice(0, 2), { advanced: false }))).toBe(false);
    expect(absentStreak([])).toBe(0);
  });
});

describe("يحتاج متابعة", () => {
  it("كشف فات موعده، وحلقة توقف نصفها، وفرع هبط حضوره", () => {
    const students = [1, 2, 3, 4, 5, 6].map((i) => st(i, 1)).concat(st(9, 3));
    const b = boot(students);
    b.submissions = b.submissions.filter((s) => !(s.circleId === 2 && s.weekStart === "2026-11-28"));
    const m = buildModel(b, [
      ...[1, 2, 3, 4].flatMap((i) => every(i, 1, NOV, { advanced: false })), ...[5, 6].flatMap((i) => every(i, 1, NOV)),
      ...every(9, 3, OCT), ...every(9, 3, NOV, { absenceDays: 1 }),
    ], NOW);
    const s = signals(m);
    expect(s.map((x) => x.id)).toEqual(["late", "stuck-1", "drop-attendance-2"]);
    expect(s[0]).toMatchObject({ path: "uploads/2026-11-28", detail: expect.stringContaining("حلقة 2 في عناقب") });
    expect(s[1]!.detail).toContain("4 من 6");
    expect(s[2]!.detail).toBe("75% في نوفمبر، وكان 100% في أكتوبر.");
  });

  it("R27: لا يُعدّ كشفاً متأخراً ما كان قبل بداية فرعه في النظام", () => {
    const b = boot([st(1, 1)]);
    b.submissions = b.submissions.filter((s) => s.circleId !== 2 || s.weekStart < "2026-11-28");
    b.branches[0]!.liveFrom = "2026-12-05";
    expect(signals(buildModel(b, every(1, 1, NOV), NOW)).map((x) => x.id)).not.toContain("late");
  });
});

describe("هبوط الحفظ", () => {
  it("يُنبَّه عليه من 15 نقطة، لا مما دونها", () => {
    const at = (n: number) => signals(buildModel(boot([st(9, 3)]), [
      ...OCT.slice(0, 4).flatMap((w) => every(9, 3, [w])), ...NOV.map((w, i) => fact(9, 3, w, { advanced: i >= n })),
    ], NOW)).map((s) => s.id);
    expect(at(0)).not.toContain("drop-hifz-2");
    expect(at(1)).toContain("drop-hifz-2");
  });
});

describe("أشهر الطالب", () => {
  it("تُعدّ الأسابيع التي حضرها فقط، الأحدث أولاً", () => {
    const r = monthsOf([fact(1, 1, OCT[0]!, { advanced: null }), fact(1, 1, NOV[0]!), fact(1, 1, NOV[1]!, { advanced: false }), fact(1, 1, NOV[2]!, { absenceDays: 4, reviewed: false })]);
    expect(r).toEqual([
      { month: "2026-11", attendance: 8 / 12, advanced: [1, 2], reviewed: [2, 2] },
      { month: "2026-10", attendance: 1, advanced: [0, 0], reviewed: [1, 1] },
    ]);
  });
});
