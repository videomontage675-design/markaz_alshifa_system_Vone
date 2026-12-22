// جاهزية الإعداد (س-1): ما ينقص ليعمل المشرفون، وكل نقص يفتح الموضع الذي يُصلح فيه. دوال صرفة لتُختبر وحدها.
import type { Bootstrap, UserDTO } from "@alshifa/domain";
import type { Section } from "./sections";
import type { IconName } from "../components/Icon";

export interface Gap { id: string; section: "users" | "circles" | "roster"; title: string; detail: string; path: string; action: string; branchId: number; icon: IconName }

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
      id: `sup-${b.id}`, section: "users", title: `فرع ${b.name} بلا مشرف`, path: `admin/users/branch-${b.id}`, action: "اربطه", branchId: b.id, icon: "user-plus",
      detail: sup[0] ? `${sup[0].displayName} موقوف` : "",
    });
  }
  for (const b of branches.filter((x) => !circles.some((c) => c.branchId === x.id)))
    out.push({ id: `cir-${b.id}`, section: "circles", title: `فرع ${b.name} بلا حلقات`, detail: "", path: "admin/circles/new", action: "أضف", branchId: b.id, icon: "book" });
  for (const c of circles.filter((x) => !data.teachers.find((t) => t.id === x.teacherId)?.isActive))
    out.push({ id: `tch-${c.id}`, section: "circles", title: `معلم ${c.name} موقوف`, detail: inBranch(c.branchId), path: `admin/circles/${c.id}`, action: "اختر", branchId: c.branchId, icon: "away" });
  for (const c of circles.filter((x) => !data.students.some((s) => s.circleId === x.id)))
    out.push({ id: `std-${c.id}`, section: "roster", title: `${c.name} بلا طلاب`, detail: inBranch(c.branchId), path: `admin/roster/${c.id}`, action: "ارفعه", branchId: c.branchId, icon: "sheet-up" });
  return out;
}

/** صف في «بقي للتجهيز»: الكشوف الأولى الناقصة صف واحد، فأول الإعداد قد تنقصه عشرات الكشوف. */
export interface SetupRow { id: string; title: string; detail: string; path: string; action: string; icon: IconName; tone: "error" | "warn" | "neutral" }

const plural = (n: number, one: string, two: string, few: string, many: string) => n === 1 ? one : n === 2 ? two : `${n} ${n <= 10 ? few : many}`;
const names = (list: string[]) => list.length > 3 ? `${list.slice(0, 3).join(" · ")} · …` : list.join(" · ");

export function setupRows(data: Pick<Bootstrap, "branches" | "circles" | "teachers">, gaps: readonly Gap[]): SetupRow[] {
  const rows: SetupRow[] = gaps.filter((g) => g.section !== "roster")
    .map((g) => ({ id: g.id, title: g.title, detail: g.detail, path: g.path, action: g.action, icon: g.icon, tone: g.section === "users" ? "error" : "warn" }));
  const roster = gaps.filter((g) => g.section === "roster");
  if (roster.length === 1) rows.push({ ...roster[0]!, tone: "warn" });
  else if (roster.length > 1) {
    const where = [...new Set(roster.map((g) => data.branches.find((b) => b.id === g.branchId)?.name ?? ""))];
    rows.push({ id: "roster", title: `${plural(roster.length, "حلقة", "حلقتان", "حلقات", "حلقة")} بلا كشف أول`, detail: names(where), path: "admin/roster", action: "ارفع", icon: "sheet-up", tone: "warn" });
  }
  // معلم على رأس العمل لا يدرّس حلقة: ليس نقصاً يوقف الفرع، فيأتي آخراً بلون هادئ
  const busy = new Set(data.circles.filter((c) => c.status === "active").map((c) => c.teacherId));
  const idle = data.teachers.filter((t) => t.isActive && !busy.has(t.id));
  if (idle.length) rows.push({
    id: "idle", title: `${plural(idle.length, "معلم", "معلمان", "معلمين", "معلماً")} بلا حلقة`, detail: names(idle.map((t) => t.fullName)),
    path: "admin/teachers", action: "عيّن", icon: "assign", tone: "neutral",
  });
  return rows;
}

/** الفروع النشطة الجاهزة: لا نقص عليها. */
export function branchReadiness(data: Pick<Bootstrap, "branches">, gaps: readonly Gap[]): { ready: { id: number; name: string }[]; total: number } {
  const active = data.branches.filter((b) => b.status === "active");
  const short = new Set(gaps.map((g) => g.branchId));
  return { ready: active.filter((b) => !short.has(b.id)), total: active.length };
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
