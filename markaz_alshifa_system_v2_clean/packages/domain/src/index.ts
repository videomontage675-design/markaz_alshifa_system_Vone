export * from "./quran";
export * from "./units";
export * from "./access";
export * from "./announcements";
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
  { code: "excellent", label: "ممتاز" },
  { code: "very_good", label: "جيد جداً" },
  { code: "good", label: "جيد" },
  { code: "average", label: "مقبول" },
] as const;

export * from "./report-doc";
export * from "./format";
