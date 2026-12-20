import { describe, expect, it } from "vitest";
import { nextStart } from "./daily-suggest";

describe("بداية التسميع المقترحة", () => {
  it("يكمل السورة من الآية التالية", () =>
    expect(nextStart({ unit: "surah", from: 80, to: 80, fromAyah: 1, toAyah: 10 }, "backward"))
      .toEqual({ unit: "surah", from: 80, to: 80, fromAyah: 11, toAyah: 11 }));
  it("بعد تمام السورة: التالية باتجاه الحفظ", () => {
    expect(nextStart({ unit: "surah", from: 80, to: 80, fromAyah: 1, toAyah: 42 }, "backward"))
      .toEqual({ unit: "surah", from: 79, to: 79, fromAyah: 1, toAyah: 1 });
    expect(nextStart({ unit: "surah", from: 2, to: 3 }, "forward").from).toBe(4);
  });
  it("الصفحة والجزء: التالي، ولا يتجاوز المصحف", () => {
    expect(nextStart({ unit: "page", from: 10, to: 12 }, "forward")).toEqual({ unit: "page", from: 13, to: 13 });
    expect(nextStart({ unit: "juz", from: 1, to: 1 }, "backward").from).toBe(1);
  });
});
