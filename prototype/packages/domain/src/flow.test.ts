import { describe, expect, it } from "vitest";
import {
  completedJuz, JUZ_SURAH_BOUNDS,
  absentEntry, expectedEntry, expectedReview, hifzReached, usualPace, weekRoster,
  prefillEntry, exceptionsSummary, type StoredRecord, type StudentWeek,
  deriveMonthly, parseLegacyRange, parsePositionCell, parseUnitCell, surahByName,
  todayAtCenter, isMonthOver, previousMonth, monthLabel,
  DEFAULT_GRADES,
} from "./index";

const grades = DEFAULT_GRADES.map((g) => g.code);
const rec = (weekStart: string, over: Partial<StoredRecord> = {}): StoredRecord => ({
  studentId: 1001, circleId: 1, weekStart, absenceDays: 0, excuseDays: 0,
  hifz: { unit: "surah", from: 67, to: 68 }, review: { unit: "surah", from: 78, to: 114 },
  grade: "good", note: null, ...over,
});

describe("التعبئة المسبقة و«لا تغيير» (ق-03، §6)", () => {
  it("الغياب صفر، و«من» الحفظ مما انتهى إليه، والمراجعة والتقدير كما كانا", () => {
    const e = prefillEntry(rec("2026-11-28", { absenceDays: 2 }), "forward");
    expect(e).toMatchObject({ absenceDays: 0, excuseDays: 0, hifz: { unit: "surah", from: 68, to: 68 }, grade: "good" });
    expect(e.review).toEqual({ unit: "surah", from: 78, to: 114 });
  });
  it("من الناس: الحد هو «من»", () => {
    expect(prefillEntry(rec("2026-11-28"), "backward").hifz).toEqual({ unit: "surah", from: 67, to: 67 });
  });
  it("الطالب الجديد يُعبأ من موضعه في الكشف الأول، والتقدير يُختار", () => {
    const e = prefillEntry(undefined, "backward", { unit: "surah", from: 78, to: 114 });
    expect(e.hifz).toEqual({ unit: "surah", from: 78, to: 78 });
    expect(e.grade).toBe("");
  });
});

describe("الأسبوع المتوقع: يأتي جاهزاً، والمشرف يؤكد أو يغيّر", () => {
  const s = (from: number, to = from) => ({ unit: "surah" as const, from, to });
  /** الأحدث أولاً */
  const past = (...l: { h: [number, number?]; r?: [number, number] | null; g?: string }[]) =>
    l.map((x, i) => rec(`2026-11-${28 - i * 7}`.replace(/-(\d)$/, "-0$1"), {
      hifz: s(x.h[0], x.h[1]), review: x.r ? s(...x.r) : null, grade: x.g ?? "good" }));

  it("السرعة وسيط التقدم، فلا يغيّرها أسبوع شاذ", () => {
    expect(usualPace(past({ h: [80] }, { h: [81] }, { h: [87] }, { h: [88] }), "backward")).toBe(1);
    expect(usualPace(past({ h: [80] }, { h: [80] }, { h: [80] }, { h: [81] }), "backward")).toBe(0);
    expect(usualPace(past({ h: [9] }, { h: [7] }, { h: [5] }), "forward")).toBe(2);
    expect(usualPace(past({ h: [80] }), "backward")).toBe(1);
  });
  it("الحفظ: من بعد موضعه السابق، في اتجاه الطالب، وبترتيب المصحف", () => {
    expect(expectedEntry(past({ h: [80] }, { h: [82] }, { h: [84] }), "backward").hifz).toEqual(s(78, 79));
    expect(expectedEntry(past({ h: [7] }, { h: [6] }), "forward").hifz).toEqual(s(8));
    expect(expectedEntry(past({ h: [80] }, { h: [80] }), "backward").hifz).toEqual(s(80));
    expect(hifzReached(s(80), 82, "backward")).toEqual(s(82)); // تصحيح إلى الوراء
  });
  it("لا يتجاوز آخر المصحف، ولا تنبيه تراجع", () => {
    expect(expectedEntry(past({ h: [114] }, { h: [113] }), "forward").hifz).toEqual(s(114));
    expect(expectedEntry(past({ h: [1] }, { h: [2] }), "backward").hifz).toEqual(s(1));
  });
  it("المراجعة: من يتابع يُتوقع له التالي، ويعود إلى البداية إن بلغ موضع حفظه", () => {
    expect(expectedReview(past({ h: [80], r: [105, 107] }, { h: [81], r: [108, 110] }), "backward")).toEqual(s(102, 104));
    expect(expectedReview(past({ h: [80], r: [82, 84] }, { h: [81], r: [85, 87] }), "backward")).toEqual(s(81));
    expect(expectedReview(past({ h: [80], r: [81, 83] }, { h: [81], r: [84, 86] }), "backward")).toEqual(s(112, 114));
    expect(expectedReview(past({ h: [9], r: [3, 4] }, { h: [8], r: [1, 2] }), "forward")).toEqual(s(5, 6));
  });
  it("المراجعة: من يكرر يُتوقع له ما راجعه آخر مرة، ولو تخلله أسبوع بلا مراجعة", () => {
    expect(expectedReview(past({ h: [80], r: [81, 114] }, { h: [81], r: [82, 114] }), "backward")).toEqual(s(81, 114));
    expect(expectedReview(past({ h: [80] }, { h: [81], r: [100, 114] }), "backward")).toEqual(s(100, 114));
    expect(expectedReview(past({ h: [80] }), "backward")).toBeNull();
  });
  it("التقدير كالسابق (R10)، والطالب الجديد يُختار تقديره، والغائب يبقى حيث هو", () => {
    expect(expectedEntry(past({ h: [80], g: "weak" }), "backward")).toMatchObject({ grade: "weak", absenceDays: 0, excuseDays: 0, note: "" });
    expect(expectedEntry([], "backward", s(78, 114))).toMatchObject({ hifz: s(78), grade: "" });
    expect(absentEntry(past({ h: [80, 82], r: [100, 114] }), "backward")).toEqual({ hifz: s(80), review: null });
    expect(absentEntry([], "backward")).toEqual({ hifz: null, review: null });
  });
  it("طلاب الكشف: الرفع الأول بلا من سُجّل في حلقة أخرى، والتعديل لمن في الكشف فقط", () => {
    const now = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const recs = [{ studentId: 1, circleId: 10 }, { studentId: 2, circleId: 20 }];
    expect(weekRoster(now, recs, 10, false).map((x) => x.id)).toEqual([1, 3]);
    expect(weekRoster(now, recs, 10, true).map((x) => x.id)).toEqual([1]);
  });
});

describe("ملخص الاستثناءات قبل الرفع (ق-13)", () => {
  const history = [rec("2026-11-28"), rec("2026-11-21"), rec("2026-11-14")];
  const st = (id: number, entry: Partial<StudentWeek["entry"]>, h = history): StudentWeek => ({
    studentId: id, name: `طالب ${id}`, direction: "forward", history: h,
    entry: { absenceDays: 0, excuseDays: 0, hifz: { unit: "surah", from: 68, to: 68 }, review: null, grade: "good", note: "", ...entry },
  });
  const s = exceptionsSummary([
    st(1, { absenceDays: 2 }),
    st(2, { hifz: { unit: "surah", from: 68, to: 70 } }),
    st(3, { hifz: { unit: "surah", from: 60, to: 60 } }),
    st(4, { grade: "" }),
    st(5, { excuseDays: 1 }, []),
  ], { meetingDays: 4, gradeCodes: grades });

  it("الغائبون ومن له عذر", () => {
    expect(s.absent).toEqual([1]);
    expect(s.excused).toEqual([5]);
  });
  it("من تقدّم حفظه", () => expect(s.advanced).toEqual([2]));
  it("من لم يتقدم منذ 3 أسابيع، ولا يُعدّ من لا تاريخ له", () => {
    expect(s.stalled).toEqual(expect.arrayContaining([1, 4]));
    expect(s.stalled).not.toContain(2);
    expect(s.stalled).not.toContain(5);
  });
  it("التراجع غير المؤكد والأخطاء", () => {
    expect(s.unconfirmedRegressions).toEqual([3]);
    expect(s.errors.map((e) => e.studentId)).toEqual([4]);
    expect(s.errors[0]!.issues[0]!.code).toBe("GRADE_INVALID");
  });
});

describe("تقرير الشهر المستنبط (ق-11، R13)", () => {
  const records = [
    rec("2026-11-07", { absenceDays: 1, grade: "average" }),
    rec("2026-11-14", { excuseDays: 2, hifz: { unit: "surah", from: 68, to: 69 } }),
    rec("2026-11-28", { absenceDays: 3, grade: "very_good", hifz: { unit: "surah", from: 69, to: 70 } }),
    rec("2026-10-31", { absenceDays: 4 }), // أكتوبر: خارج الشهر
  ];
  const r = deriveMonthly("2026-11", [1001, 1002], records, ["2026-11-07", "2026-11-14", "2026-11-28"]);
  it("أسابيع نوفمبر 2026 أربعة سبوت، والناقص يظهر", () => {
    expect(r.weeks).toEqual(["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"]);
    expect(r.missingWeeks).toEqual(["2026-11-21"]);
  });
  it("آخر موضع، ومجموع الغياب والعذر، وآخر تقدير", () => {
    expect(r.rows[0]).toMatchObject({
      hifz: { unit: "surah", from: 69, to: 70 }, absenceTotal: 4, excuseTotal: 2, lastGrade: "very_good", weeksRecorded: 3,
    });
  });
  it("الطالب الذي لا سجل له يظهر بلا أرقام لا بأصفار مضللة", () => {
    expect(r.rows[1]).toMatchObject({ hifz: null, lastGrade: null, weeksRecorded: 0 });
  });
});

describe("الأجزاء المكتملة (ق-12، س-3)", () => {
  it("الحدود 30 جزءاً متصلة", () => {
    expect(JUZ_SURAH_BOUNDS).toHaveLength(30);
    expect(JUZ_SURAH_BOUNDS[29]).toEqual([78, 114]);
  });
  it("من الناس: حتى النبأ = جزء عمّ، وحتى الملك = جزءان", () => {
    expect(completedJuz({ unit: "surah", from: 78, to: 78 }, "backward")).toBe(1);
    expect(completedJuz({ unit: "surah", from: 80, to: 80 }, "backward")).toBe(0);
    expect(completedJuz({ unit: "surah", from: 67, to: 67 }, "backward")).toBe(2);
    expect(completedJuz({ unit: "surah", from: 1, to: 1 }, "backward")).toBe(30);
  });
  it("من البقرة: حتى البقرة = جزءان، وحتى آل عمران = 3", () => {
    expect(completedJuz({ unit: "surah", from: 2, to: 2 }, "forward")).toBe(2);
    expect(completedJuz({ unit: "surah", from: 3, to: 3 }, "forward")).toBe(3);
    expect(completedJuz({ unit: "surah", from: 114, to: 114 }, "forward")).toBe(30);
  });
  it("بالأجزاء", () => {
    expect(completedJuz({ unit: "juz", from: 5, to: 5 }, "forward")).toBe(5);
    expect(completedJuz({ unit: "juz", from: 28, to: 28 }, "backward")).toBe(3);
  });
});

describe("تحويل النص الحر (§6، ASR-15): لا يُخمَّن", () => {
  it.each([
    ["الروم", { unit: "surah", from: 30, to: 30 }],
    ["سورة طه", { unit: "surah", from: 20, to: 20 }],
    ["من الملك إلى القلم", { unit: "surah", from: 67, to: 68 }],
    ["من النبأ الى الناس", { unit: "surah", from: 78, to: 114 }],
    ["النبأ - الناس", { unit: "surah", from: 78, to: 114 }],
    ["الجزء الثاني", { unit: "juz", from: 2, to: 2 }],
    ["جزء عم", { unit: "juz", from: 30, to: 30 }],
    ["الجزء الحادي والعشرون", { unit: "juz", from: 21, to: 21 }],
    ["مراجعة 15 أجزاء", { unit: "juz", from: 1, to: 15 }],
    ["من الجزء 1 إلى 3", { unit: "juz", from: 1, to: 3 }],
    ["تبارك", { unit: "surah", from: 67, to: 67 }],
  ])("«%s»", (text, expected) => expect(parseLegacyRange(text)).toEqual(expected));

  it.each(["", "نصف البقرة", "صفحة 20", "من الملك إلى الجزء 3", "شيء ما"])("لا يُفهم: «%s»", (text) => {
    expect(parseLegacyRange(text)).toBeNull();
  });

  it("خانات Excel", () => {
    expect(parseUnitCell("سورة")).toBe("surah");
    expect(parseUnitCell("جزء")).toBe("juz");
    expect(parseUnitCell("لا مراجعة")).toBe("none");
    expect(parseUnitCell("صفحة")).toBeNull();
    expect(parsePositionCell("surah", "الإخلاص")).toBe(112);
    expect(parsePositionCell("surah", "67")).toBe(67);
    expect(parsePositionCell("juz", "30")).toBe(30);
    expect(parsePositionCell("juz", "31")).toBeNull();
    expect(surahByName("ال عمران")).toBe(3);
  });
});

describe("وقت المركز (ف-3)", () => {
  it("اليوم بتوقيت اليمن: منتصف الليل في UTC هو الثالثة صباحاً هناك", () => {
    expect(todayAtCenter(new Date("2026-12-04T21:30:00Z"))).toBe("2026-12-05");
    expect(todayAtCenter(new Date("2026-12-04T20:30:00Z"))).toBe("2026-12-04");
  });
  it("الشهر", () => {
    expect(isMonthOver("2026-11", new Date("2026-12-05T08:00:00Z"))).toBe(true);
    expect(isMonthOver("2026-12", new Date("2026-12-05T08:00:00Z"))).toBe(false);
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(monthLabel("2026-11")).toBe("نوفمبر 2026");
  });
});

import { deadlineOf, latestDueWeek, nowAtCenter } from "./index";
describe("موعد الرفع (ج-4)", () => {
  const d = { weekday: 4, time: "20:00" };
  it("الخميس 20:00 من الأسبوع نفسه", () => expect(deadlineOf("2026-12-05", d)).toBe("2026-12-10 20:00"));
  it("قبل الموعد تعرض اللوحة الأسبوع السابق، وبعده الجاري", () => {
    expect(nowAtCenter(new Date("2026-12-10T16:59:00Z"))).toBe("2026-12-10 19:59");
    expect(latestDueWeek(d, new Date("2026-12-10T16:59:00Z"))).toBe("2026-11-28");
    expect(latestDueWeek(d, new Date("2026-12-10T17:00:00Z"))).toBe("2026-12-05");
  });
});
