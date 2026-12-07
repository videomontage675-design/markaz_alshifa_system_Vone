// خيارات بطاقة الطالب في الإدخال: قوائم الحفظ والمراجعة بترتيب حفظ الطالب نفسه. دوال صرفة لتُختبر وحدها.
import {
  absentEntry, expectedEntry, frontier, hifzReached, spanRange, unitMax,
  type Direction, type Range, type StoredRecord, type StudentDTO, type Unit, type WeeklyEntry,
} from "@alshifa/domain";

const step = (d: Direction) => (d === "forward" ? 1 : -1);
const origin = (u: Unit, d: Direction) => (d === "forward" ? 1 : unitMax(u));
const end = (u: Unit, d: Direction) => (d === "forward" ? unitMax(u) : 1);
/** المواضع من a إلى b بترتيب حفظ الطالب، أو لا شيء إن كان b قبل a. */
function path(a: number, b: number, d: Direction): number[] {
  const n = step(d) * (b - a);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => a + i * step(d));
}

export interface Choices {
  unit: Unit;
  /** موضع البداية الذي يُكتب «من …»، أو null إن لم يُعرف */
  from: number | null;
  /** المواضع التي يُختار منها */
  list: number[];
  value: number | null;
}

/** prev: موضعه السابق (آخر أسبوع، أو الكشف الأول). value = from تعني «لم يتقدّم». */
export function hifzChoices(hifz: Range | null, prev: Range | null, d: Direction): Choices {
  const unit = hifz?.unit ?? prev?.unit ?? "surah";
  const from = prev && prev.unit === unit ? frontier(prev, d) : null;
  const value = hifz ? frontier(hifz, d) : null;
  const list = from === null ? path(origin(unit, d), end(unit, d), d) : path(from, end(unit, d), d).slice(1);
  // تراجع سجّله المشرف من «تفاصيل أخرى»
  if (value !== null && value !== from && !list.includes(value)) list.unshift(value);
  return { unit, from, list, value };
}

export const hifzAt = (c: Choices, prev: Range | null, n: number, d: Direction): Range =>
  prev && c.from !== null ? hifzReached(prev, n, d) : { unit: c.unit, from: n, to: n };

/** المراجعة من بدايتها حتى موضع الحفظ. suggested: المتوقع، تؤخذ منه البداية لمن لا مراجعة له الآن. */
export function reviewChoices(review: Range | null, suggested: Range | null, hifz: Range | null, d: Direction): Choices & { from: number } {
  const base = review ?? suggested;
  const unit = base?.unit ?? "surah";
  const from = base ? (d === "forward" ? base.from : base.to) : origin(unit, d);
  const value = review && frontier(review, d);
  let list = path(from, hifz?.unit === unit ? frontier(hifz, d) : end(unit, d), d);
  if (!list.length) list = path(from, end(unit, d), d);
  if (value !== null && !list.includes(value)) list = path(from, value, d);
  return { unit, from, list, value };
}

export const reviewAt = (c: Choices & { from: number }, n: number): Range => spanRange(c.unit, c.from, n);

/** أيام غيابه كلها، بعذر أو دونه. */
export const missedDays = (e: WeeklyEntry) => e.absenceDays + e.excuseDays;

/** ما تعرضه البطاقة قبل أي لمس. المنقطع يُتوقع غيابه، فلا تسجّل له لمسةٌ حضوراً لم يحدث. */
export function expectedFor(s: StudentDTO, history: readonly StoredRecord[], meetingDays: number): WeeklyEntry {
  const e = expectedEntry(history, s.direction, s.baseline);
  return s.status === "dropout" ? { ...e, absenceDays: meetingDays, ...absentEntry(history, s.direction, s.baseline) } : e;
}

/** تغيير عدد أيام الغياب. من غاب الأسبوع كله يبقى حفظه حيث هو، ومن عاد عن ذلك يعود إليه المتوقع. */
export function withMissed(
  e: WeeklyEntry, days: number, excused: boolean, meetingDays: number, s: StudentDTO, history: readonly StoredRecord[],
): WeeklyEntry {
  const next = { ...e, absenceDays: excused ? 0 : days, excuseDays: excused ? days : 0 };
  const was = missedDays(e) >= meetingDays, now = days >= meetingDays;
  if (now && !was) {
    const a = absentEntry(history, s.direction, s.baseline);
    return { ...next, review: null, hifz: a.hifz ?? e.hifz, regressionConfirmed: false };
  }
  if (was && !now) {
    const x = expectedEntry(history, s.direction, s.baseline);
    return { ...next, hifz: x.hifz ?? e.hifz, review: x.review };
  }
  return next;
}

/** ملاحظات جاهزة: اختيار لا كتابة. تُحفظ نصاً واحداً مفصولاً بفواصل. */
export const READY_NOTES = ["مريض", "مسافر", "ظرف عائلي", "يحتاج متابعة", "متميّز"];
const SEP = "، ";
export const notesOf = (note?: string) => (note ? note.split(SEP) : []);
export const toggleNote = (note: string | undefined, n: string) => {
  const l = notesOf(note);
  return (l.includes(n) ? l.filter((x) => x !== n) : [...l, n]).join(SEP);
};
