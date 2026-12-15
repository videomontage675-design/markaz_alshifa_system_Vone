export * from "./quran";
export * from "./names";
export * from "./calendar";
export * from "./memorization";
export * from "./messages";
export * from "./weekly";
export * from "./attendance";
export * from "./time";
export * from "./juz";
export * from "./week-flow";
export * from "./monthly";
export * from "./insights";
export * from "./period";
export * from "./legacy";
export * from "./launch";
export type * from "./contracts";

/** سلّم التقدير الافتراضي (§4، أ-4). يُعدَّل من الإعدادات (م غ-10). */
export const DEFAULT_GRADES = [
  { code: "very_good", label: "جيد جداً" },
  { code: "good", label: "جيد" },
  { code: "average", label: "متوسط" },
  { code: "weak", label: "ضعيف" },
] as const;

export type Role = "manager" | "admin" | "supervisor";

export const ROLE_LABELS: Record<Role, string> = {
  manager: "مديرة المركز",
  admin: "مسؤول النظام",
  supervisor: "مشرف الفرع",
};
export * from "./report-doc";
export * from "./format";
