import { describe, expect, it } from "vitest";
import { advancedFrom, missedWeek, packFacts, rateOf, unpackFacts, type Fact } from "./insights";
import { monthlyConcerns } from "./monthly";

const W = ["2026-11-07", "2026-11-14", "2026-11-21"];
const f = (p: Partial<Fact> = {}): Fact => ({
  studentId: 1, circleId: 1, week: W[0]!, meetingDays: 4, absenceDays: 0, excuseDays: 0, advanced: true, reviewed: true, grade: "good", ...p,
});
const good = new Set(["good"]);

describe("ضغط حقائق الإحصاء", () => {
  it("تعود كما كانت، ومعها الأسبوع غير المرفوع والطالب المنقول", () => {
    const facts = [
      f(), f({ week: W[2], absenceDays: 1, excuseDays: 2, advanced: null, reviewed: false, grade: "weak" }),
      f({ circleId: 2, week: W[1], advanced: false }), f({ studentId: 7, week: W[1] }),
    ];
    const back = unpackFacts(JSON.parse(JSON.stringify(packFacts(facts, W, "x"))));
    expect(back).toHaveLength(4);
    expect(back).toEqual(expect.arrayContaining(facts));
  });
});

describe("النسب", () => {
  it("الحضور من كل الأيام، والعذر ليس حضوراً", () => {
    expect(rateOf("attendance", [f({ absenceDays: 1 }), f({ excuseDays: 1 })], good)).toBe(0.75);
  });
  it("من غاب الأسبوع كله لا يُنقص الحفظ والمراجعة والتقدير", () => {
    const away = f({ absenceDays: 2, excuseDays: 2, advanced: false, reviewed: false, grade: "weak" });
    expect(missedWeek(away)).toBe(true);
    for (const k of ["hifz", "review", "grade"] as const) expect(rateOf(k, [f(), away], good)).toBe(1);
  });
  it("ما لا يُعرف لا يُحسب، ولا شيء يعني null لا صفراً (R9)", () => {
    expect(rateOf("hifz", [f({ advanced: null }), f({ advanced: false })], good)).toBe(0);
    expect(rateOf("hifz", [f({ advanced: null })], good)).toBeNull();
    for (const k of ["attendance", "review", "grade"] as const) expect(rateOf(k, [], good)).toBeNull();
  });
  it("التقدّم بحسب اتجاه الطالب، ولا يُعرف بلا سابق", () => {
    const s = (from: number, to = from) => ({ unit: "surah" as const, from, to });
    expect(advancedFrom(s(80), s(79, 80), "backward")).toBe(true);
    expect(advancedFrom(s(80), s(80), "backward")).toBe(false);
    expect(advancedFrom(null, s(80), "backward")).toBeNull();
  });
});

describe("ما يحتاج نظر المديرة في التقرير الشهري", () => {
  const ok = { missingWeeks: 0, editOpen: false, attendanceRate: 0.9, previousRate: 0.92 };
  it("السليم بلا ملاحظات، ولا مقارنة لأول شهر", () => {
    expect(monthlyConcerns(ok)).toEqual([]);
    expect(monthlyConcerns({ ...ok, previousRate: null })).toEqual([]);
  });
  it("النقص، وطلب التعديل، وهبوط 10 نقاط كما تظهر على الشاشة", () => {
    expect(monthlyConcerns({ missingWeeks: 1, editOpen: true, attendanceRate: 0.804, previousRate: 0.896 })).toEqual(["missing", "edit_open", "drop"]);
    expect(monthlyConcerns({ ...ok, attendanceRate: 0.83 })).toEqual([]);
    // الحد من إعدادات المسؤول: 5 نقاط تجعل هبوط 0.83 تنبيهاً
    expect(monthlyConcerns({ ...ok, attendanceRate: 0.83 }, 0.05)).toEqual(["drop"]);
  });
});
