// جاهزية الإعداد (س-1): ما ينقص ليعمل المشرفون، وكل نقص يفتح الموضع الذي يُصلح فيه. دوال صرفة لتُختبر وحدها.
import type { Bootstrap, UserDTO } from "@alshifa/domain";
import type { Section } from "./sections";

export interface Gap { id: string; section: "users" | "circles" | "roster"; title: string; detail: string; path: string; action: string }

export function setupGaps(data: Pick<Bootstrap, "branches" | "circles" | "teachers" | "students">, users: readonly UserDTO[]): Gap[] {
  const out: Gap[] = [];
  const branches = data.branches.filter((b) => b.status === "active");
  const circles = data.circles.filter((c) => c.status === "active");
  const inBranch = (id: number) => `فرع ${data.branches.find((b) => b.id === id)?.name ?? ""}`;
  for (const b of branches) {
    // من يرفع كشوف الفرع: مساحة عمل المشرف، أياً كان اسم دوره
    const sup = users.filter((u) => u.workspace === "supervisor" && u.branchIds.includes(b.id));
    if (sup.some((u) => u.isActive)) continue;
    out.push({
      id: `sup-${b.id}`, section: "users", title: `فرع ${b.name} بلا مشرف`, path: `admin/users/branch-${b.id}`, action: "اربطه",
      detail: sup[0] ? `حساب مشرفه موقوف: ${sup[0].displayName}` : "لن تُرفع كشوفه حتى يُربط بمشرف",
    });
  }
  for (const b of branches.filter((x) => !circles.some((c) => c.branchId === x.id)))
    out.push({ id: `cir-${b.id}`, section: "circles", title: `فرع ${b.name} بلا حلقات`, detail: "أضف حلقته الأولى ومعلمها", path: "admin/circles/new", action: "أضف" });
  for (const c of circles.filter((x) => !data.teachers.find((t) => t.id === x.teacherId)?.isActive))
    out.push({ id: `tch-${c.id}`, section: "circles", title: `معلم ${c.name} موقوف`, detail: `${inBranch(c.branchId)}. اختر معلماً على رأس العمل`, path: `admin/circles/${c.id}`, action: "اختر" });
  for (const c of circles.filter((x) => !data.students.some((s) => s.circleId === x.id)))
    out.push({ id: `std-${c.id}`, section: "roster", title: `${c.name} بلا طلاب`, detail: `${inBranch(c.branchId)}. ارفع كشفها الأول من Excel`, path: `admin/roster/${c.id}`, action: "ارفعه" });
  return out;
}

/** أقسام مسؤول النظام: عدد ما في كل قسم بجانب اسمه، وعدد ما ينقص عليه. */
export function adminSections(data: Pick<Bootstrap, "branches" | "circles" | "teachers">, users: readonly UserDTO[] | null, gaps: readonly Gap[]): { sections: Section[]; counts: Record<string, number> } {
  const counts: Record<string, number> = {};
  for (const g of gaps) counts[g.section] = (counts[g.section] ?? 0) + 1;
  return {
    counts,
    sections: [
      { key: "branches", path: "admin/branches", label: "الفروع", icon: "building", total: data.branches.length },
      { key: "circles", path: "admin/circles", label: "الحلقات", icon: "book", total: data.circles.length },
      { key: "teachers", path: "admin/teachers", label: "المعلمون", icon: "person", total: data.teachers.length },
      { key: "users", path: "admin/users", label: "الحسابات", icon: "key", total: users?.length },
      { key: "roster", path: "admin/roster", label: "الكشوف الأولى", icon: "table" },
      { key: "settings", path: "admin/settings", label: "الإعدادات", icon: "gear" },
    ],
  };
}
