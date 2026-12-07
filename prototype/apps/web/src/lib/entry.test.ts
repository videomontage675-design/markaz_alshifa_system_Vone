import { describe, expect, it } from "vitest";
import { shortNames, type Range, type StoredRecord, type StudentDTO } from "@alshifa/domain";
import { expectedFor, hifzAt, hifzChoices, reviewAt, reviewChoices, toggleNote, withMissed } from "./entry";

const s = (from: number, to = from): Range => ({ unit: "surah", from, to });
const j = (from: number, to = from): Range => ({ unit: "juz", from, to });
const student: StudentDTO = {
  id: 1, fullName: "أ ب ج د", gender: "male", birthYear: null, circleId: 1, guardianPhone: null, enrolledOn: "2026-01-01",
  status: "regular", direction: "backward", notebookOrder: 1, baseline: null,
};
const rec = (hifz: Range, review: Range | null): StoredRecord => ({
  studentId: 1, circleId: 1, weekStart: "2026-11-28", absenceDays: 0, excuseDays: 0, hifz, review, grade: "good", note: null,
});

describe("قائمة الحفظ", () => {
  it("تبدأ بعد موضعه السابق، وفي اتجاهه", () => {
    const c = hifzChoices(s(79), s(80), "backward");
    expect(c).toMatchObject({ from: 80, value: 79 });
    expect(c.list.slice(0, 3)).toEqual([79, 78, 77]);
    expect(hifzAt(c, s(80), 77, "backward")).toEqual(s(77, 79));
    expect(hifzAt(c, s(80), 80, "backward")).toEqual(s(80));
    expect(hifzChoices(s(5), s(3), "forward").list[0]).toBe(4);
  });
  it("الطالب الجديد يختار من القائمة كلها، ومن ختمها لا شيء بعده", () => {
    const c = hifzChoices(null, null, "backward");
    expect([c.list[0], c.list.length, c.from, c.value]).toEqual([114, 114, null, null]);
    expect(hifzAt(c, null, 100, "backward")).toEqual(s(100));
    expect(hifzChoices(s(1), s(1), "backward").list).toEqual([]);
  });
  it("التراجع وتغيير الوحدة من «تفاصيل أخرى» يبقيان ظاهرين", () => {
    expect(hifzChoices(s(85), s(80), "backward").list[0]).toBe(85);
    expect(hifzChoices(j(28), s(80), "backward")).toMatchObject({ unit: "juz", from: null, value: 28 });
  });
});

describe("قائمة المراجعة", () => {
  it("من بداية المراجعة حتى موضع حفظه", () => {
    const c = reviewChoices(s(100, 104), null, s(98), "backward");
    expect(c).toMatchObject({ from: 104, value: 100 });
    expect(c.list).toEqual([104, 103, 102, 101, 100, 99, 98]);
    expect(reviewAt(c, 102)).toEqual(s(102, 104));
  });
  it("من لم يراجع تبدأ قائمته من المتوقع، وإلا من أول حفظه", () => {
    expect(reviewChoices(null, s(100, 104), s(98), "backward")).toMatchObject({ from: 104, value: null });
    expect(reviewChoices(null, null, s(112), "backward").list).toEqual([114, 113, 112]);
  });
  it("مراجعة تجاوزت موضع الحفظ لا تضيع", () => {
    expect(reviewChoices(s(90, 92), null, s(91), "backward").list).toEqual([92, 91, 90]);
    expect(reviewChoices(s(70, 72), null, s(91), "backward").list).toContain(70);
  });
});

describe("الغياب والملاحظات", () => {
  const h = [rec(s(80), s(100, 104))];
  it("من غاب الأسبوع كله يبقى حفظه حيث هو، ومن عاد عنه يعود المتوقع", () => {
    const e = expectedFor(student, h, 4);
    expect(e).toMatchObject({ hifz: s(79), absenceDays: 0 });
    const gone = withMissed(e, 4, true, 4, student, h);
    expect(gone).toMatchObject({ absenceDays: 0, excuseDays: 4, hifz: s(80), review: null });
    expect(withMissed(gone, 1, false, 4, student, h)).toMatchObject({ absenceDays: 1, excuseDays: 0, hifz: s(79), review: s(100, 104) });
  });
  it("المنقطع يُتوقع غيابه", () => {
    expect(expectedFor({ ...student, status: "dropout" }, h, 4)).toMatchObject({ absenceDays: 4, hifz: s(80), review: null });
  });
  it("الملاحظات الجاهزة تُضاف وتُزال ولا تمس ما كُتب", () => {
    expect(toggleNote(toggleNote("انتقل بيته", "مريض"), "مسافر")).toBe("انتقل بيته، مريض، مسافر");
    expect(toggleNote("انتقل بيته، مريض", "مريض")).toBe("انتقل بيته");
  });
});

describe("الاسم المختصر", () => {
  it("الأول واللقب، ثم الأب عند التشابه، ثم الاسم كاملاً", () => {
    const m = shortNames([
      "عبد الله سالم علي القاسمي", "أحمد علي حسن الصبري", "أحمد صالح حسن الصبري", "زيد عمر علي العبسي", "زيد عمر حسن العبسي",
    ].map((fullName, id) => ({ id, fullName })));
    expect([...m.values()].map((x) => x.replace(/ /g, " "))).toEqual(
      ["عبد الله القاسمي", "أحمد علي الصبري", "أحمد صالح الصبري", "زيد عمر علي العبسي", "زيد عمر حسن العبسي"]);
  });
});
