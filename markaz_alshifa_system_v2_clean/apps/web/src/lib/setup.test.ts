import { describe, expect, it } from "vitest";
import type { Bootstrap, UserDTO } from "@alshifa/domain";
import { adminSections, setupGaps } from "./setup";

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
      ["فرع ضية بلا مشرف", "admin/users/branch-2"],
      ["فرع ضية بلا حلقات", "admin/circles/new"],
      ["معلم حلقة الهدى موقوف", "admin/circles/2"],
      ["حلقة الهدى بلا طلاب", "admin/roster/2"],
    ]);
  });
  it("فرع حساب مشرفه موقوف يُعدّ بلا مشرف، ويُقال من هو", () => {
    const g = setupGaps(data, [sup([1, 2], false)]).filter((x) => x.section === "users");
    expect(g).toHaveLength(2);
    expect(g[0]!.detail).toContain("سالم");
  });
  it("الرقم على القسم الذي يُصلح فيه النقص", () => {
    const { sections, counts } = adminSections(data, null, setupGaps(data, [sup([1])]));
    expect(counts).toEqual({ users: 1, circles: 2, roster: 1 });
    expect(sections.find((s) => s.key === "branches")!.total).toBe(3);
    expect(sections.find((s) => s.key === "users")!.total).toBeUndefined();
  });
});
