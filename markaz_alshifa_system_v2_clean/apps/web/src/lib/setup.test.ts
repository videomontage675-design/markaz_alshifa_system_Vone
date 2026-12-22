import { describe, expect, it } from "vitest";
import type { Bootstrap, UserDTO } from "@alshifa/domain";
import { branchDots, branchReadiness, setupGaps, setupRows } from "./setup";

const data = {
  branches: [{ id: 1, name: "عناقب", status: "active" }, { id: 2, name: "ضية", status: "active" }, { id: 3, name: "قديم", status: "suspended" }],
  teachers: [{ id: 1, isActive: true }, { id: 2, isActive: false }],
  circles: [{ id: 1, branchId: 1, teacherId: 1, name: "حلقة النور", status: "active" }, { id: 2, branchId: 1, teacherId: 2, name: "حلقة الهدى", status: "active" }, { id: 3, branchId: 2, teacherId: 1, name: "موقوفة", status: "inactive" }],
  students: [{ circleId: 1 }],
} as unknown as Bootstrap;
const sup = (branchIds: number[], isActive = true) => ({ id: 1, role: "supervisor", workspace: "supervisor", displayName: "سالم", branchIds, isActive }) as UserDTO;

describe("جاهزية الإعداد", () => {
  it("كل نقص يفتح الموضع الذي يُصلح فيه، والموقوف لا يُحسب", () => {
    expect(setupGaps(data, [sup([1])]).map((g) => [g.title, g.path])).toEqual([
      ["فرع ضية بلا مشرف", "people/branch-2"],
      ["فرع ضية بلا حلقات", "branches/2/circles"],
      ["معلم حلقة الهدى موقوف", "branches/1/circles"],
      ["حلقة الهدى بلا طلاب", "roster/2"],
    ]);
  });
  it("فرع حساب مشرفه موقوف يُعدّ بلا مشرف، ويُقال من هو", () => {
    const g = setupGaps(data, [sup([1, 2], false)]).filter((x) => x.section === "users");
    expect(g).toHaveLength(2);
    expect(g[0]!.detail).toContain("سالم");
    // يُفتح حسابه ليُعاد تفعيله: حساب جديد للفرع يرفضه الخادم ما دام الموقوف مسنداً إليه
    expect(g[0]).toMatchObject({ path: "people/u1", action: "فعّله" });
  });
  it("نقاط الفرع: الحلقات والمشرف والكشوف", () => {
    const gaps = setupGaps(data, [sup([1])]);
    expect(branchDots(gaps, 1)).toEqual({ circles: "warn", supervisor: "ok", roster: "warn" });
    expect(branchDots(gaps, 2)).toEqual({ circles: "error", supervisor: "error", roster: "error" });
  });
  it("الكشوف الأولى الناقصة صف واحد، والمعلم بلا حلقة آخراً بلون هادئ", () => {
    const d = { ...data, circles: [...data.circles, { id: 4, branchId: 2, teacherId: 1, name: "حلقة الفجر", status: "active" }],
      teachers: [...data.teachers, { id: 3, fullName: "سمية", isActive: true }] } as unknown as Bootstrap;
    const rows = setupRows(d, setupGaps(d, [sup([1])]));
    expect(rows.find((r) => r.id === "roster")).toMatchObject({ title: "حلقتان بلا كشف أول", detail: "عناقب · ضية", path: "roster" });
    expect(rows.at(-1)).toMatchObject({ id: "idle", title: "معلم بلا حلقة", detail: "سمية", tone: "neutral" });
  });
  it("الفرع الجاهز لا نقص عليه، والموقوف لا يُعدّ", () => {
    const r = branchReadiness(data, setupGaps(data, [sup([1, 2])]));
    expect(r.total).toBe(2);
    expect(r.ready).toEqual([]);
  });
});
