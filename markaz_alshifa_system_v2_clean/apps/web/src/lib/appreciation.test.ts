import { describe, expect, it } from "vitest";
import { dayLabel, PHRASES, phraseOfDay } from "./appreciation";

describe("عبارة اليوم", () => {
  it("ثابتة في اليوم، وتتبدل في اليوم التالي، وتدور على الكل", () => {
    expect(phraseOfDay("2026-12-20")).toBe(phraseOfDay("2026-12-20"));
    expect(phraseOfDay("2026-12-21")).not.toBe(phraseOfDay("2026-12-20"));
    const seen = PHRASES.map((_, i) => phraseOfDay(`2026-12-${String(i + 1).padStart(2, "0")}`));
    expect(new Set(seen).size).toBe(PHRASES.length);
  });
  it("اسم اليوم وتاريخه", () => expect(dayLabel("2026-12-20")).toBe("الأحد 20/12/2026"));
});
