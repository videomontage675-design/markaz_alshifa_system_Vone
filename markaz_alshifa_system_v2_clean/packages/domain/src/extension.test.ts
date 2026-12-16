// نقاط التوسع في الحزمة (ADR-0017، مقترح): الإذن الفعلي، وسجل وحدات الموضع، وقراءة الموضع الواحدة.
import { describe, expect, it } from "vitest";
import { can, effectivePermissions, inScope, PERMISSION_GROUPS, PERMISSION_LIST } from "./access";
import { isValidRange, readRange } from "./memorization";
import { completedJuz } from "./juz";
import { isUnit, UNIT_CODES, unitHasAyahs, unitLabel, unitMax } from "./units";

describe("الإذن الفعلي", () => {
  it("أذونات الدور، ثم الممنوح، ناقصاً المسحوب (السحب يغلب)", () => {
    const p = effectivePermissions(["week.submit", "insights.view"], [
      { permission: "followup.remind", effect: "grant" },
      { permission: "insights.view", effect: "revoke" },
    ]);
    expect(p).toEqual(["week.submit", "followup.remind"]);
    expect(effectivePermissions(["week.submit"], [{ permission: "week.submit", effect: "grant" }, { permission: "week.submit", effect: "revoke" }])).toEqual([]);
  });
  it("إذن لم يعد في الشيفرة يُتجاهل، والترتيب ثابت بترتيب القائمة", () => {
    expect(effectivePermissions(["old.removed", "reports.export", "week.submit"], [])).toEqual(["week.submit", "reports.export"]);
    expect(PERMISSION_LIST.length).toBeGreaterThan(10);
  });
  it("كل إذن في مجموعة عرض واحدة", () => {
    expect(PERMISSION_GROUPS.flatMap(([, ps]) => ps).sort()).toEqual([...PERMISSION_LIST].sort());
  });
  it("النطاق: null كل الفروع", () => {
    expect(inScope({ branchIds: null }, 7)).toBe(true);
    expect(inScope({ branchIds: [1, 2] }, 7)).toBe(false);
    expect(can({ permissions: ["week.submit"] }, "monthly.decide")).toBe(false);
  });
});

describe("سجل وحدات الموضع", () => {
  it("السورة والجزء بحدودهما المعروفة", () => {
    expect(UNIT_CODES).toEqual(["surah", "juz"]);
    expect([unitMax("surah"), unitMax("juz")]).toEqual([114, 30]);
    expect(unitLabel("juz", 30)).toBe("الجزء 30");
    expect([unitHasAyahs("surah"), unitHasAyahs("juz")]).toEqual([true, false]);
    expect(isUnit("page")).toBe(false);
  });
  it("كل وحدة لها طريقة في عدّ الأجزاء المكتملة (تقرير الداعمين)", () => {
    for (const u of UNIT_CODES) expect(Number.isInteger(completedJuz({ unit: u, from: 1, to: 1 }, "forward"))).toBe(true);
  });
  it("قراءة الموضع من مدخل غير موثوق: الشكل هنا، والحدود في isValidRange", () => {
    expect(readRange(null)).toBeNull();
    expect(readRange({ unit: "page", from: 1, to: 2 })).toBeUndefined();
    expect(readRange({ unit: "surah", from: 2, to: 2, fromAyah: 1 })).toBeUndefined();
    expect(readRange({ unit: "surah", from: 2, to: 2, fromAyah: 1, toAyah: 5, extra: 1 })).toEqual({ unit: "surah", from: 2, to: 2, fromAyah: 1, toAyah: 5 });
    expect(isValidRange(readRange({ unit: "juz", from: 1, to: 31 })!)).toBe(false);
    expect(isValidRange({ unit: "juz", from: 3, to: 3, fromAyah: 1, toAyah: 2 })).toBe(false);
  });
});
