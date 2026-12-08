import { describe, expect, it } from "vitest";
import { canReload, type Moment } from "./update";

const calm: Moment = { page: "", dialogOpen: false, typed: false, requests: 0, hidden: false, quietMs: 6000 };

describe("متى يُطبَّق التحديث", () => {
  it("في صفحة عادية هادئة، أو والتطبيق في الخلفية", () => {
    expect(canReload(calm)).toBe(true);
    expect(canReload({ ...calm, page: "students" })).toBe(true);
    expect(canReload({ ...calm, quietMs: 0, hidden: true })).toBe(true);
  });
  it.each<[string, Partial<Moment>]>([
    ["إدخال الأسبوع", { page: "week" }],
    ["نافذة مفتوحة", { dialogOpen: true }],
    ["كتابة لم تُحفظ", { typed: true }],
    ["طلب لم يصل رده", { requests: 1 }],
  ])("لا يقطع: %s، ولو كان التطبيق في الخلفية", (_, m) => {
    expect(canReload({ ...calm, ...m })).toBe(false);
    expect(canReload({ ...calm, ...m, hidden: true })).toBe(false);
  });
  it("ولا والمستخدم يلمس الشاشة", () => {
    expect(canReload({ ...calm, quietMs: 1000 })).toBe(false);
  });
});
