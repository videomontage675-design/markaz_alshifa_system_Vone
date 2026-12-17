import { describe, expect, it } from "vitest";
import { columnGroups, columnLooks, fromToColumns, numbered, placeCells, wholeSurah } from "./index";

describe("وثيقة التقرير", () => {
  it("الأعمدة المتجاورة بعنوان واحد تُضم، وغيرها وحده", () => {
    expect(columnGroups(["الاسم", ...fromToColumns("الحفظ"), ...fromToColumns("المراجعة"), "التقدير"])).toEqual([
      { group: null, titles: ["الاسم"] }, { group: "الحفظ", titles: ["من", "إلى"] }, { group: "المراجعة", titles: ["من", "إلى"] }, { group: null, titles: ["التقدير"] },
    ]);
  });
  it("«م» يُضاف في الأول، والاسم بعده هو البارز وإلى اليمين", () => {
    const s = numbered({ columns: ["الاسم", "الغياب"], rows: [["زيد", 2], ["عمر", 0]] });
    expect(s.rows).toEqual([[1, "زيد", 2], [2, "عمر", 0]]);
    expect(columnLooks(s)).toEqual([{ text: false, bold: false }, { text: true, bold: true }, { text: false, bold: false }]);
  });
  it("«من» و«إلى»: السورة والآية، أو السورة وحدها للسجل القديم، أو الجزء", () => {
    expect(placeCells(wholeSurah(80))).toEqual(["عبس 1", "عبس 42"]);
    expect(placeCells({ unit: "surah", from: 93, to: 114 })).toEqual(["الضحى", "الناس"]);
    expect(placeCells({ unit: "juz", from: 30, to: 30 })).toEqual(["الجزء 30", "الجزء 30"]);
    expect(placeCells(null)).toEqual(["لا مراجعة", ""]);
    expect(placeCells(null, "—")).toEqual(["—", "—"]);
  });
});
