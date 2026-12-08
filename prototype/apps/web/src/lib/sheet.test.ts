import { describe, expect, it } from "vitest";
import { absenceChip, sheetTotals } from "./sheet";

const r = (absenceDays = 0, excuseDays = 0) => ({ absenceDays, excuseDays });

describe("الكشف بعد رفعه", () => {
  it("يحسب الحضور ومن غابوا، والعذر منهم", () => {
    expect(sheetTotals([r(), r(1), r(0, 1), r()], 5)).toEqual({ rate: 0.9, students: 4, missed: 2 });
  });
  it("كشف بلا سجلات: لا نسبة، لا صفر (R9)", () => {
    expect(sheetTotals([], 5)).toEqual({ rate: null, students: 0, missed: 0 });
  });
  it("عبارة الغياب بحسب الأيام والجنس", () => {
    expect(absenceChip(r(), 5, true)).toBe("");
    expect(absenceChip(r(1), 5, false)).toBe("غاب يوماً");
    expect(absenceChip(r(1, 1), 5, true)).toBe("غابت يومين");
    expect(absenceChip(r(5), 5, true)).toBe("غابت الأسبوع كله");
    expect(absenceChip(r(0, 1), 5, true)).toBe("عذر يوم");
    expect(absenceChip(r(0, 3), 5, true)).toBe("عذر 3 أيام");
  });
});
