import { describe, expect, it } from "vitest";
import type { Bootstrap } from "@alshifa/domain";
import { branchesText, isFresh, managerSections, markSeen, sectionCounts, type Section } from "./sections";
import type { Task } from "./tasks";
import type { Signal } from "./signals";

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const section: Section = { key: "plan", path: "plan", label: "الخطة", icon: "book", fresh: true };

describe("أقسام الصفحة الرئيسية", () => {
  it("الرقم لما يحتاج المشرف فعلاً، لا لكشوف الأسبوع التي لم تُرفع بعد", () => {
    const data = { students: [{ status: "dropout" }, { status: "regular" }] } as Bootstrap;
    const tasks = ["todo", "todo", "fix", "reopened"].map((state) => ({ state }) as Task);
    expect(sectionCounts(data, tasks, 1)).toEqual({ circles: 2, reports: 1, dropouts: 1 });
    expect(sectionCounts({ students: [] as unknown } as Bootstrap, [], 0)).toEqual({ circles: 0, reports: 0, dropouts: 0 });
  });
  it("«جديد» حتى يُفتح القسم، ولكل حساب على حدة", () => {
    const s = memory();
    expect(isFresh(section, 1, s)).toBe(true);
    markSeen(section, 1, s);
    expect(isFresh(section, 1, s)).toBe(false);
    expect(isFresh(section, 2, s)).toBe(true);
    expect(isFresh({ ...section, fresh: undefined }, 2, s)).toBe(false);
  });
  it("أقسام المديرة: كل تنبيه رقم على قسمه، والقسم يُفتح على موضعه", () => {
    const signal = (section: Signal["section"], count: number, path = ""): Signal => ({ id: `${section}${path}`, title: "", detail: "", path, section, count });
    const { sections, counts } = managerSections([{ month: "2026-10", count: 2 }, { month: "2026-11", count: 15 }],
      [signal("uploads", 3, "uploads/2026-11-28"), signal("stats", 1, "a"), signal("stats", 1, "b"), signal("dropouts", 4)]);
    expect(counts).toEqual({ monthly: 17, uploads: 3, stats: 2, dropouts: 4 });
    const path = (k: string) => sections.find((s) => s.key === k)!.path;
    expect([path("monthly"), path("uploads"), path("requests")]).toEqual(["monthly/2026-10", "uploads/2026-11-28", "requests"]);
    const quiet = managerSections([], []);
    expect(quiet.counts).toEqual({ monthly: 0 });
    expect(quiet.sections.map((s) => s.path)).toEqual(["uploads", "monthly", "requests", "launch", "dropouts", "notifications/new"]);
  });
  it("أسماء الفروع", () => {
    expect(branchesText(["عناقب"])).toBe("فرع عناقب");
    expect(branchesText(["الشرقي", "بني جعفر"])).toBe("فرعا الشرقي وبني جعفر");
    expect(branchesText(["وبرة", "العين", "الوادي"])).toBe("فروع وبرة والعين والوادي");
  });
});
