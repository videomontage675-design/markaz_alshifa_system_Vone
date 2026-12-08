import { describe, expect, it } from "vitest";
import {
  SURAHS, searchSurahs, surahName, unitLabel,
  normalizeArabic, nameKey, isFourPartName,
  isSaturday, weekStartOf, monthOfWeek, weeksOfMonth, addWeeks,
  compareProgress, prefillHifz, isValidRange, rangeLabel, reachedLabel, AYAH_COUNTS, ayahCount, completedJuz, type Range,
  validateWeeklyEntry, canSubmit, type WeeklyEntry, type WeeklyContext,
  attendedDays, attendanceRate, dropoutStreak, shouldAlertDropout, isCounted,
  DEFAULT_GRADES,
} from "./index";

const grades = DEFAULT_GRADES.map((g) => g.code);

describe("البيانات المرجعية للمصحف (§6)", () => {
  it("114 سورة بترتيب المصحف", () => {
    expect(SURAHS).toHaveLength(114);
    expect(surahName(1)).toBe("الفاتحة");
    expect(surahName(67)).toBe("الملك");
    expect(surahName(78)).toBe("النبأ");
    expect(surahName(114)).toBe("الناس");
    expect(new Set(SURAHS).size).toBe(114);
  });
  it("البحث بأول الحروف، مع «ال» ودونها، وبالرقم", () => {
    expect(searchSurahs("ملك")).toContain(67);
    expect(searchSurahs("الملك")).toEqual([67]);
    expect(searchSurahs("النا")).toEqual([79, 114]);
    expect(searchSurahs("الناس")).toEqual([114]);
    expect(searchSurahs("اخلاص")).toEqual([112]); // الإخلاص بهمزة تُطبَّع
    expect(searchSurahs("20")).toEqual([20]);
    expect(searchSurahs("999")).toEqual([]);
  });
  it("تسمية الوحدة", () => {
    expect(unitLabel("surah", 30)).toBe("الروم");
    expect(unitLabel("juz", 2)).toBe("الجزء 2");
  });
});

describe("تطبيع الأسماء وكشف التكرار (R2)", () => {
  it("يوحّد الهمزات والتاء المربوطة والتشكيل والمسافات", () => {
    expect(normalizeArabic("  أَحْمَد   إبراهيم ")).toBe("احمد ابراهيم");
    expect(nameKey("فاطمة علي")).toBe(nameKey("فاطمه  علي"));
    expect(normalizeArabic("مصطفى")).toBe("مصطفي");
  });
  it("الاسم الرباعي (§4)", () => {
    expect(isFourPartName("محمد علي أحمد سالم")).toBe(true);
    expect(isFourPartName("محمد علي")).toBe(false);
  });
});

describe("تقويم الأسابيع (R17، ج-1)", () => {
  it("الأسبوع يبدأ السبت", () => {
    expect(isSaturday("2026-12-05")).toBe(true);
    expect(weekStartOf("2026-12-09")).toBe("2026-12-05");
    expect(weekStartOf("2026-12-05")).toBe("2026-12-05");
    expect(weekStartOf("2026-12-11")).toBe("2026-12-05"); // الجمعة آخر الأسبوع
  });
  it("الأسبوع ينتسب إلى شهر سبته ولو وقعت معظم أيامه في الشهر التالي", () => {
    expect(monthOfWeek("2026-01-31")).toBe("2026-01");
    expect(weeksOfMonth("2026-01")).toEqual(["2026-01-03", "2026-01-10", "2026-01-17", "2026-01-24", "2026-01-31"]);
    expect(weeksOfMonth("2026-12")).toEqual(["2026-12-05", "2026-12-12", "2026-12-19", "2026-12-26"]);
  });
  it("يرفض بداية أسبوع ليست سبتاً والتواريخ غير الصحيحة", () => {
    expect(() => monthOfWeek("2026-12-06")).toThrow();
    expect(() => weekStartOf("2026-02-30")).toThrow();
  });
  it("الانتقال بين الأسابيع عبر السنوات", () => {
    expect(addWeeks("2026-12-26", 1)).toBe("2027-01-02");
  });
});

describe("صيغة الحفظ واتجاهه (أ-3، R6، R8، ج-2)", () => {
  it("«إلى» لا يسبق «من»، والقيم ضمن الوحدة", () => {
    expect(isValidRange({ unit: "surah", from: 67, to: 68 })).toBe(true);
    expect(isValidRange({ unit: "surah", from: 30, to: 30 })).toBe(true);
    expect(isValidRange({ unit: "surah", from: 68, to: 67 })).toBe(false);
    expect(isValidRange({ unit: "juz", from: 1, to: 31 })).toBe(false);
    expect(isValidRange({ unit: "surah", from: 0, to: 2 })).toBe(false);
  });
  it("من البقرة: التقدم أن يزيد «إلى»", () => {
    const prev = { unit: "surah" as const, from: 2, to: 3 };
    expect(compareProgress(prev, { unit: "surah", from: 3, to: 4 }, "forward")).toBe("advanced");
    expect(compareProgress(prev, { unit: "surah", from: 2, to: 2 }, "forward")).toBe("regressed");
    expect(compareProgress(prev, prev, "forward")).toBe("same");
  });
  it("من الناس: التقدم أن ينقص «من»", () => {
    const prev = { unit: "surah" as const, from: 100, to: 114 };
    expect(compareProgress(prev, { unit: "surah", from: 95, to: 100 }, "backward")).toBe("advanced");
    expect(compareProgress(prev, { unit: "surah", from: 105, to: 114 }, "backward")).toBe("regressed");
  });
  it("اختلاف الوحدة لا يُقارن", () => {
    expect(compareProgress({ unit: "surah", from: 2, to: 2 }, { unit: "juz", from: 1, to: 1 }, "forward")).toBe("incomparable");
  });
  it("التعبئة المسبقة تبدأ مما انتهى إليه الطالب (ق-03)", () => {
    expect(prefillHifz({ unit: "surah", from: 67, to: 68 }, "forward")).toEqual({ unit: "surah", from: 68, to: 68 });
    expect(prefillHifz({ unit: "surah", from: 78, to: 114 }, "backward")).toEqual({ unit: "surah", from: 78, to: 78 });
  });
});

describe("التحقق من السجل الأسبوعي (ق-06)", () => {
  const ctx: WeeklyContext = { meetingDays: 4, gradeCodes: grades, direction: "forward" };
  const ok: WeeklyEntry = {
    absenceDays: 0, excuseDays: 0,
    hifz: { unit: "surah", from: 67, to: 68 },
    review: null, grade: "good",
  };

  it("سجل صحيح يُقبل، و«لا مراجعة» مسموحة (R14)", () => {
    const issues = validateWeeklyEntry(ok, ctx);
    expect(issues).toEqual([]);
    expect(canSubmit(issues)).toBe(true);
  });
  it("الغياب والعذر لا يتجاوزان أيام الانعقاد (R6، R19)", () => {
    const issues = validateWeeklyEntry({ ...ok, absenceDays: 3, excuseDays: 2 }, ctx);
    expect(issues.map((i) => i.code)).toEqual(["DAYS_EXCEED_MEETING"]);
    expect(issues[0]!.message).toBe("مجموع الغياب والعذر (5) أكبر من أيام انعقاد الحلقة (4).");
    expect(canSubmit(issues)).toBe(false);
  });
  it("لا خانة فارغة في الحفظ (R15)، ولا قيم سالبة أو كسرية", () => {
    const codes = validateWeeklyEntry({ ...ok, hifz: null, absenceDays: -1, excuseDays: 1.5 }, ctx).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["HIFZ_REQUIRED", "ABSENCE_INVALID", "EXCUSE_INVALID"]));
  });
  it("التقدير من القائمة فقط، والمراجعة صحيحة الترتيب", () => {
    const codes = validateWeeklyEntry({ ...ok, grade: "ممتاز", review: { unit: "juz", from: 15, to: 1 } }, ctx).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["GRADE_INVALID", "REVIEW_RANGE"]));
  });
  it("تراجع الحفظ ينبّه، ويُقبل بعد تأكيد المشرف (R8)", () => {
    const withPrev = { ...ctx, previousHifz: { unit: "surah" as const, from: 67, to: 70 } };
    const warned = validateWeeklyEntry(ok, withPrev);
    expect(warned.map((i) => [i.code, i.severity])).toEqual([["HIFZ_REGRESSED", "warning"]]);
    expect(canSubmit(warned)).toBe(false);
    expect(canSubmit(validateWeeklyEntry({ ...ok, regressionConfirmed: true }, withPrev))).toBe(true);
  });
});

describe("الحضور والانقطاع والعدّ (R5، R11، R18)", () => {
  it("الحضور = الانعقاد − الغياب − العذر", () => {
    expect(attendedDays(4, 1, 1)).toBe(2);
  });
  it("نسبة الحضور، ولا نسبة لحلقة لم ترفع (R9)", () => {
    expect(attendanceRate([{ meetingDays: 4, absenceDays: 1, excuseDays: 0 }, { meetingDays: 4, absenceDays: 0, excuseDays: 0 }])).toBe(7 / 8);
    expect(attendanceRate([])).toBeNull();
  });
  const full = (weekStart: string) => ({ weekStart, meetingDays: 4, absenceDays: 4, excuseDays: 0 });
  it("أربعة أسابيع غياب كامل متتالية دون عذر تبلغ المدة (ق-09)", () => {
    const weeks = ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"].map(full);
    expect(dropoutStreak(weeks)).toBe(4);
    expect(shouldAlertDropout(4, 4)).toBe(true);
    expect(shouldAlertDropout(5, 4)).toBe(false);
  });
  it("العذر يقطع التتابع (ج-8)", () => {
    const weeks = [full("2026-11-07"), { ...full("2026-11-14"), absenceDays: 3, excuseDays: 1 }, full("2026-11-21")];
    expect(dropoutStreak(weeks)).toBe(1);
  });
  it("الأسبوع غير المرفوع لا يُحتسب ولا يقطع التتابع (ج-8)", () => {
    const weeks = [full("2026-11-07"), full("2026-11-14"), /* 21 لم يُرفع */ full("2026-11-28"), full("2026-12-05")];
    expect(dropoutStreak(weeks)).toBe(4);
  });
  it("حضور يوم واحد يقطع التتابع", () => {
    expect(dropoutStreak([full("2026-11-07"), { ...full("2026-11-14"), absenceDays: 3 }])).toBe(0);
  });
  it("العدّ يشمل المنتظم والمنقطع فقط (ج-9)", () => {
    expect(["regular", "dropout", "transferred", "khatim", "left"].filter((s) => isCounted(s as never))).toEqual(["regular", "dropout"]);
  });
});

describe("أرقام الآيات (ADR-0008)", () => {
  const a = (n: number, fromAyah: number, toAyah: number): Range => ({ unit: "surah", from: n, to: n, fromAyah, toAyah });
  const s = (from: number, to = from): Range => ({ unit: "surah", from, to });
  it("عدد الآيات 6236، وفي مواضع معروفة", () => {
    expect(AYAH_COUNTS).toHaveLength(114);
    expect(AYAH_COUNTS.reduce((x, y) => x + y, 0)).toBe(6236);
    expect([1, 2, 3, 18, 36, 55, 67, 78, 96, 108, 112, 114].map(ayahCount)).toEqual([7, 286, 200, 110, 83, 78, 30, 40, 19, 3, 4, 6]);
  });
  it("النطاق: سورة واحدة، وكلا الرقمين، ضمن آياتها", () => {
    expect(isValidRange(a(78, 1, 40))).toBe(true);
    for (const bad of [a(78, 1, 41), a(78, 0, 5), a(78, 9, 5), { ...s(78), fromAyah: 1 }, { ...s(78, 79), fromAyah: 1, toAyah: 2 }, { unit: "juz" as const, from: 1, to: 1, fromAyah: 1, toAyah: 2 }]) expect(isValidRange(bad)).toBe(false);
  });
  it("التقدّم داخل السورة بآية النهاية، في الاتجاهين", () => {
    for (const d of ["forward", "backward"] as const) {
      expect(compareProgress(a(2, 1, 14), a(2, 15, 25), d)).toBe("advanced");
      expect(compareProgress(a(2, 1, 14), a(2, 14, 14), d)).toBe("same");
      expect(compareProgress(a(2, 1, 14), a(2, 1, 10), d)).toBe("regressed");
      expect(compareProgress(s(2), a(2, 1, 30), d)).toBe("incomparable"); // السجل القديم بلا آيات: لا حكم
      expect(compareProgress(a(2, 1, 14), s(2), d)).toBe("same");
      expect(compareProgress(s(2), s(2), d)).toBe("same");
    }
    expect(compareProgress(a(79, 1, 46), a(78, 1, 5), "backward")).toBe("advanced");
  });
  it("السورة التي لم تكتمل لا تُحسب في الأجزاء", () => {
    expect(completedJuz(a(78, 1, 40), "backward")).toBe(1);
    expect(completedJuz(a(78, 1, 20), "backward")).toBe(0);
    expect(completedJuz(a(2, 1, 286), "forward")).toBe(2);
    expect(completedJuz(a(2, 1, 100), "forward")).toBe(0);
  });
  it("النص كما يُقال", () => {
    expect([a(78, 1, 40), a(2, 15, 25), a(2, 14, 14), s(93, 114), s(80)].map((r) => rangeLabel(r, " إلى "))).toEqual(["النبأ", "البقرة 15 إلى 25", "البقرة 14", "الضحى إلى الناس", "عبس"]);
    expect([reachedLabel(a(2, 15, 25), "backward"), reachedLabel(a(78, 1, 40), "backward")]).toEqual(["البقرة 25", "النبأ"]);
  });
});
