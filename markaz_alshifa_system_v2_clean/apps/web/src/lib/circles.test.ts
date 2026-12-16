import { describe, expect, it } from "vitest";
import type { CircleDTO } from "@alshifa/domain";
import { matchesCircle, openingBranch, sortSheets } from "./circles";
import type { SheetState, Task } from "./tasks";

const task = (id: number, state: SheetState, branchId = 1): Task =>
  ({ circle: { id, branchId, name: `حلقة ${id}` } as CircleDTO, week: "2026-12-05", state });

describe("صفحة حلقاتي", () => {
  it("ما يحتاج عملاً أولاً، وما بدأه قبل ما لم يبدأه", () => {
    const items = [task(1, "done"), task(2, "todo"), task(3, "todo"), task(4, "fix"), task(5, "queued")];
    expect(sortSheets(items, (t) => (t.circle.id === 3 ? 5 : 0)).map((t) => t.circle.id)).toEqual([4, 3, 2, 5, 1]);
  });
  it("تُفتح على آخر اختيار، وإلا فعلى فرع العمل التالي", () => {
    expect(openingBranch([1, 2], undefined, task(1, "todo", 2))).toBe(2);
    expect(openingBranch([1, 2], 1, task(1, "todo", 2))).toBe(1);
    expect(openingBranch([1, 2], null, task(1, "todo", 2))).toBeNull();
    expect(openingBranch([1, 2], 9, task(1, "todo", 2))).toBe(2); // فرع لم يعد له
    expect(openingBranch([1, 2], undefined)).toBeNull();
  });
  it("البحث باسم الحلقة أو معلمها، دون تدقيق في الهمزة والتاء", () => {
    const c = { name: "حلقة الإحسان" } as CircleDTO;
    expect(matchesCircle(c, "الأستاذ أحمد", "الاحسان")).toBe(true);
    expect(matchesCircle(c, "الأستاذ أحمد", "احمد")).toBe(true);
    expect(matchesCircle(c, "الأستاذ أحمد", "النور")).toBe(false);
  });
});
