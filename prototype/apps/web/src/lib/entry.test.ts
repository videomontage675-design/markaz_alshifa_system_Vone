import { describe, expect, it } from "vitest";
import { shortNames, validateWeeklyEntry, type Range, type StoredRecord, type StudentDTO } from "@alshifa/domain";
import {
  asEntry, ayahInput, missing, nextSurahs, oneReview, pickSpan, pickSurah, startEntry, stayed, suggestedReview, surahOrder, toggleNote, withMissed, type DraftEntry,
} from "./entry";

const s = (from: number, to = from): Range => ({ unit: "surah", from, to });
const j = (from: number, to = from): Range => ({ unit: "juz", from, to });
const student: StudentDTO = {
  id: 1, fullName: "أ ب ج د", gender: "male", birthYear: null, circleId: 1, guardianPhone: null, enrolledOn: "2026-01-01",
  status: "regular", direction: "backward", notebookOrder: 1, baseline: null,
};
const rec = (hifz: Range, review: Range | null): StoredRecord => ({
  studentId: 1, circleId: 1, weekStart: "2026-11-28", absenceDays: 0, excuseDays: 0, hifz, review, grade: "good", note: null,
});

const a = (n: number, fromAyah: number, toAyah?: number): Range => ({ unit: "surah", from: n, to: n, fromAyah, ...(toAyah !== undefined && { toAyah }) });
const grades = ["good"];
const lacks = (e: DraftEntry, previousHifz: Range | null = null) =>
  missing(e, validateWeeklyEntry(asEntry(e), { meetingDays: 4, gradeCodes: grades, direction: "backward", previousHifz }), false);

describe("اختيار السورة (ADR-0008)", () => {
  it("يكتب نطاقها من أولها إلى آخرها", () => {
    expect(pickSurah(78, s(79), "backward")).toEqual(a(78, 1, 40));
    expect(pickSurah(78, a(78, 1, 40), "backward")).toEqual(a(78, 1, 40)); // أتمّها، ويعيدها
    expect(pickSurah(2, null, "forward")).toEqual(a(2, 1, 286));
  });
  it("السورة التي لم تكتمل: من الآية التالية، و«إلى» تنتظر كتابتها", () => {
    expect(pickSurah(2, a(2, 1, 14), "backward")).toEqual(a(2, 15));
    expect(pickSurah(2, s(2), "backward")).toEqual(a(2, 1)); // سجل قديم بلا آيات: لا يُعرف أنه أتمّها
    expect(pickSurah(3, a(2, 1, 14), "forward")).toEqual(a(3, 1, 200));
  });
  it("من سورة إلى سورة بترتيب المصحف، والواحدة بآياتها", () => {
    expect(pickSpan("surah", 114, 93)).toEqual(s(93, 114));
    expect(pickSpan("surah", 93, 93)).toEqual(a(93, 1, 11));
    expect(pickSpan("juz", 30, 30)).toEqual(j(30));
  });
  it("السور الأقرب: ما لم يتمّه، ثم ما بعده في اتجاهه", () => {
    expect(nextSurahs(a(78, 1, 40), "backward")).toEqual([77, 76, 75]);
    expect(nextSurahs(a(78, 1, 20), "backward")).toEqual([78, 77, 76]);
    expect(nextSurahs(s(113), "forward")).toEqual([114]);
    expect(nextSurahs(null, "backward")).toEqual([114, 113, 112]);
    expect(nextSurahs(j(3), "forward")).toEqual([]);
    expect(surahOrder(a(78, 1, 40), "backward").slice(0, 2)).toEqual([77, 76]);
    expect(new Set(surahOrder(s(50), "forward")).size).toBe(114);
  });
  it("المراجعة المقترحة تكمل آيات لم تتم", () => {
    expect(suggestedReview([rec(s(80), a(2, 200, 220))], "backward")).toEqual(a(2, 221, 241));
    expect(suggestedReview([rec(s(80), a(2, 260, 280))], "backward")).toEqual(a(2, 281, 286));
    expect(suggestedReview([rec(s(80), s(100, 104))], "backward")).toEqual(s(100, 104));
    expect(suggestedReview([], "backward")).toBeNull();
  });
  it("قائمة المراجعة لا تقترح من سورة إلى سورة", () => {
    expect(oneReview([rec(s(80), s(95, 114))], "backward")).toBeNull();
    expect(oneReview([rec(s(80), a(2, 200, 220))], "backward")).toEqual(a(2, 221, 241));
    expect(oneReview([rec(j(5), j(30))], "backward")).toEqual(j(30));
    expect(oneReview([], "backward")).toBeNull();
  });
  it("رقم الآية بالأرقام العربية أو الهندية، ولا يُقبل ما ليس في السورة", () => {
    expect([ayahInput("25", 78), ayahInput("٢٥", 78), ayahInput("", 78), ayahInput("40", 78)]).toEqual([25, 25, undefined, 40]);
    expect([ayahInput("41", 78), ayahInput("0", 78), ayahInput("287", 2)]).toEqual([null, null, null]);
  });
});

describe("البطاقة", () => {
  it("تُفتح على آخر سورة من الآية التالية، ومن أتمّها فعلى التي بعدها، في اتجاهه", () => {
    const hifz = (h: Range, direction: "forward" | "backward" = "backward") => startEntry({ ...student, direction }, [rec(h, null)], 4).hifz;
    expect(hifz(a(2, 1, 26))).toEqual(a(2, 27));
    expect(hifz(a(110, 1, 3))).toEqual(a(109, 1));
    expect(hifz(a(110, 1, 3), "forward")).toEqual(a(111, 1));
    expect(hifz(s(80))).toEqual(a(80, 1)); // سجل قديم بلا آيات
    expect(hifz(a(114, 1, 6), "forward")).toBeNull(); // ختم
    expect(hifz(j(5))).toBeNull();
    expect(startEntry({ ...student, baseline: s(90) }, [], 4).hifz).toEqual(a(90, 1));
  });
  it("والمراجعة بالبنية نفسها، من نمطه", () => {
    const review = (r: Range | null) => startEntry(student, [rec(s(80), r)], 4).review;
    expect(review(a(2, 200, 220))).toEqual(a(2, 221));
    expect(review(s(100, 104))).toEqual(a(104, 1));
    expect(review(null)).toBeUndefined();
  });
  it("لا تُحفظ حتى يقول المشرف إلى أين وصل، وتقول ما ينقصها", () => {
    const e = startEntry(student, [rec(s(80), s(100, 104))], 4);
    expect(e).toMatchObject({ grade: "good", absenceDays: 0 });
    expect(lacks(e)).toContain("الحفظ: اكتب إلى أي آية");
    expect(lacks({ ...e, hifz: null })).toContain("سورة الحفظ");
    expect(lacks({ ...e, hifz: a(78, 1, 41) })).toBe("سورة النبأ آياتها 40.");
    expect(lacks({ ...e, hifz: a(78, 20, 10) })).toContain("قبل");
    expect(lacks({ ...e, hifz: a(78, 1, 40) })).toContain("المراجعة: اكتب إلى أي آية");
    expect(lacks({ ...e, hifz: a(78, 1, 40), review: undefined })).toContain("اختر المراجعة");
    expect(lacks({ ...e, hifz: a(78, 1, 40), review: null, grade: "" })).toContain("التقدير");
    expect(lacks({ ...e, hifz: a(78, 1, 40), review: null })).toBeNull();
  });
  it("التراجع يحتاج تأكيداً (R8)", () => {
    const e: DraftEntry = { absenceDays: 0, excuseDays: 0, grade: "good", hifz: a(2, 1, 10), review: null };
    expect(lacks(e, a(2, 1, 14))).toContain("أكّد");
    expect(lacks({ ...e, regressionConfirmed: true }, a(2, 1, 14))).toBeNull();
  });
  it("«لم يتقدّم» تبقيه حيث كان", () => {
    expect(stayed(a(2, 1, 14), "backward")).toEqual(a(2, 14, 14));
    expect(stayed(a(78, 5, 40), "backward")).toEqual(a(78, 1, 40));
  });
});

describe("الغياب والملاحظات", () => {
  const h = [rec(s(80), s(100, 104))];
  it("من غاب الأسبوع كله يبقى حفظه حيث هو، ومن عاد عنه تعود بطاقته كما فُتحت", () => {
    const gone = withMissed({ ...startEntry(student, h, 4), hifz: a(79, 1, 46) }, 4, true, 4, student, h);
    expect(gone).toMatchObject({ absenceDays: 0, excuseDays: 4, hifz: s(80), review: null });
    const back = withMissed(gone, 1, false, 4, student, h);
    expect(back).toMatchObject({ absenceDays: 1, excuseDays: 0, hifz: a(80, 1), review: a(104, 1) });
  });
  it("المنقطع يُتوقع غيابه، فيُحفظ بلمسة", () => {
    const e = startEntry({ ...student, status: "dropout" }, h, 4);
    expect(e).toMatchObject({ absenceDays: 4, hifz: s(80), review: null });
    expect(lacks(e)).toBeNull();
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
