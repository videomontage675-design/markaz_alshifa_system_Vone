import { describe, expect, it } from "vitest";
import type { StoredRecord, StudentDTO } from "@alshifa/domain";
import { findStudents, firstOf, reachedIn, rosterOf } from "./students";

const st = (id: number, fullName: string, p: Partial<StudentDTO> = {}) =>
  ({ id, fullName, circleId: 1, status: "regular", notebookOrder: id, direction: "backward", baseline: null, ...p }) as StudentDTO;
const rec = (weekStart: string, n: number) => ({ studentId: 1, weekStart, hifz: { unit: "surah", from: n, to: n } }) as StoredRecord;

describe("صفحة الطلاب عند المشرف", () => {
  it("البحث بأي كلمات من الاسم، دون تدقيق في الهمزة، ويشمل من غادر", () => {
    const all = [st(1, "أحمد علي عمر القاسمي"), st(2, "سالم أحمد الصبري", { status: "left" })];
    expect(findStudents(all, "احمد القاسمي")!.map((s) => s.id)).toEqual([1]);
    expect(findStudents(all, "احمد")!.map((s) => s.id)).toEqual([1, 2]);
    expect(findStudents(all, "ا")).toBeNull();
    expect(findStudents(all, "خالد")).toEqual([]);
  });
  it("طلاب الحلقة بترتيب الدفتر، والمنقطع منهم لا من غادر", () => {
    const all = [st(1, "أ", { notebookOrder: 2 }), st(2, "ب", { notebookOrder: 1, status: "dropout" }), st(3, "ج", { status: "left" }), st(4, "د", { circleId: 2 })];
    expect(rosterOf(all, 1).map((s) => s.id)).toEqual([2, 1]);
  });
  it("موضع الحفظ من آخر كشف، ثم من الكشف الأول", () => {
    const s = st(1, "أ", { baseline: { unit: "surah", from: 114, to: 114 } });
    expect(reachedIn(s, [rec("2026-11-28", 80), rec("2026-11-21", 81)])).toBe("عبس");
    expect(reachedIn(s, [])).toBe("الناس");
    expect(reachedIn(st(1, "أ"), [])).toBe("لم يُسجَّل حفظ بعد");
  });
  it("يعرض أول أربعة، ولا يخفي اسماً واحداً", () => {
    expect(firstOf([1, 2, 3, 4, 5], false)).toHaveLength(5);
    expect(firstOf([1, 2, 3, 4, 5, 6], false)).toHaveLength(4);
    expect(firstOf([1, 2, 3, 4, 5, 6], true)).toHaveLength(6);
  });
});
