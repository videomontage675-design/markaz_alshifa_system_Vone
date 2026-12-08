// بطاقة الطالب في الإدخال (ADR-0008): ما تُفتح عليه، وما ينقصها، وما يُقترح في قائمة السور. دوال صرفة لتُختبر وحدها.
import {
  absentEntry, ayahCount, expectedReview, frontier, prefillHifz, reachedEnd, SURAH_COUNT, surahName, wholeSurah,
  type Direction, type Issue, type Range, type StoredRecord, type StudentDTO, type WeeklyEntry,
} from "@alshifa/domain";

/** ما لم يُرفع بعد: review غائبة = لم يختر المشرف، وnull = «لم يراجع». وtoAyah الغائبة = لم تُكتب آية النهاية. */
export type DraftEntry = Omit<WeeklyEntry, "review"> & { review?: Range | null };
export const asEntry = (e: DraftEntry): WeeklyEntry => ({ ...e, review: e.review ?? null });

const step = (d: Direction) => (d === "forward" ? 1 : -1);
const inMushaf = (n: number) => n >= 1 && n <= SURAH_COUNT;

export const equalRange = (a: Range | null | undefined, b: Range | null | undefined) =>
  a === b || Boolean(a && b && a.unit === b.unit && a.from === b.from && a.to === b.to && a.fromAyah === b.fromAyah && a.toAyah === b.toAyah);

/** موضعه قبل هذا الأسبوع: آخر كشف، أو الكشف الأول. */
export const beforeOf = (s: StudentDTO, history: readonly StoredRecord[]): Range | null => history[0]?.hifz ?? s.baseline;

/**
 * اختيار سورة يكتب نطاقها من أولها إلى آخرها.
 * إلا السورة التي كان فيها ولم يُعرف أنه أتمّها: يبدأ بعد آيته، وتبقى «إلى» حتى تُكتب. فلا يُسجَّل إتمام لم يحدث.
 */
export function pickSurah(n: number, before: Range | null, d: Direction): Range {
  if (before?.unit !== "surah" || before.from !== before.to || frontier(before, d) !== n || reachedEnd(before)) return wholeSurah(n);
  return { unit: "surah", from: n, to: n, fromAyah: Math.min(ayahCount(n), (before.toAyah ?? 0) + 1) };
}

/** من سورة إلى سورة: سور كاملة بترتيب المصحف، أياً كان ترتيب الاختيار. والسورة الواحدة بآياتها. */
export const pickSpan = (unit: Range["unit"], a: number, b: number): Range =>
  unit === "surah" && a === b ? wholeSurah(a) : { unit, from: Math.min(a, b), to: Math.max(a, b) };

/** السور الأقرب لحفظه: ما لم يتمّه، ثم التي بعده في اتجاهه. */
export function nextSurahs(before: Range | null, d: Direction, count = 3): number[] {
  if (before && before.unit !== "surah") return [];
  const at = before ? frontier(before, d) : d === "forward" ? 0 : SURAH_COUNT + 1;
  const first = before && reachedEnd(before) === false ? at : at + step(d);
  return Array.from({ length: count }, (_, i) => first + i * step(d)).filter(inMushaf);
}

/** المراجعة المقترحة من نمطه: مقطع بعده، أو ما يكرره. */
export function suggestedReview(history: readonly StoredRecord[], d: Direction): Range | null {
  const last = history.find((h) => h.review)?.review;
  if (last && reachedEnd(last) === false) {
    const from = last.toAyah! + 1;
    return { ...last, fromAyah: from, toAyah: Math.min(ayahCount(last.to), from + last.toAyah! - last.fromAyah!) };
  }
  const r = expectedReview(history, d);
  return r && pickSpan(r.unit, r.from, r.to);
}

/** المتوقع في قائمة المراجعة: سورة واحدة أو جزء. ومن كان يراجع عدة سور لا يُقترح له نطاقها (ADR-0008، قاعدة 7). */
export function oneReview(history: readonly StoredRecord[], d: Direction): Range | null {
  const r = suggestedReview(history, d);
  return r && r.from === r.to ? r : null;
}

/** كل السور بترتيب حفظه، بدءاً مما بعد موضعه. */
export function surahOrder(before: Range | null, d: Direction): number[] {
  const start = nextSurahs(before, d, 1)[0] ?? (d === "forward" ? 1 : SURAH_COUNT);
  const all = Array.from({ length: SURAH_COUNT }, (_, i) => (d === "forward" ? i + 1 : SURAH_COUNT - i));
  const k = all.indexOf(start);
  return [...all.slice(k), ...all.slice(0, k)];
}

/** يكفي معها مربع التأكيد في البطاقة */
export const CONFIRM_LESS = "الحفظ أقل من الأسبوع السابق. أكّد أنه صحيح.";

/** أول ما ينقص البطاقة، بكلام يقول ما يُعمل. null: جاهزة للحفظ. */
export function missing(e: DraftEntry, issues: readonly Issue[], female: boolean): string | null {
  const ayat = (r: Range | null | undefined, what: string) => {
    if (!r || (r.fromAyah === undefined && r.toAyah === undefined)) return null;
    if (r.toAyah === undefined) return `${what}: اكتب إلى أي آية، أو اضغط «كامل السورة».`;
    if (r.fromAyah === undefined) return `${what}: اكتب من أي آية.`;
    const max = ayahCount(r.to);
    if (r.toAyah > max || r.fromAyah > max) return `سورة ${surahName(r.to)} آياتها ${max}.`;
    return r.fromAyah < 1 || r.fromAyah > r.toAyah ? `${what}: «إلى» قبل «من».` : null;
  };
  if (!e.hifz) return "اختر سورة الحفظ.";
  const h = ayat(e.hifz, "الحفظ");
  if (h) return h;
  if (e.review === undefined) return `اختر المراجعة، أو «${female ? "لم تراجع" : "لم يراجع"}».`;
  const r = ayat(e.review, "المراجعة");
  if (r) return r;
  if (issues.some((i) => i.code === "GRADE_INVALID")) return "اختر التقدير.";
  if (issues.some((i) => i.code === "HIFZ_REGRESSED")) return CONFIRM_LESS;
  return issues.find((i) => i.severity === "error")?.message ?? null;
}

/** رقم آية كما كُتب، بالأرقام العربية أو الهندية. undefined: الخانة فارغة. null: ليس في السورة، فلا يُقبل. */
export function ayahInput(text: string, surah: number): number | undefined | null {
  const n = ayahNumber(text);
  return n === undefined || (n >= 1 && n <= ayahCount(surah)) ? n : null;
}
function ayahNumber(text: string): number | undefined {
  const t = text.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, "").slice(0, 3);
  return t ? Number(t) : undefined;
}

/** أيام غيابه كلها، بعذر أو دونه. */
export const missedDays = (e: Pick<WeeklyEntry, "absenceDays" | "excuseDays">) => e.absenceDays + e.excuseDays;

/** بداية سورة تنتظر آية النهاية. */
const opening = (n: number, fromAyah = 1): Range => ({ unit: "surah", from: n, to: n, fromAyah });

/** الحفظ: آخر سورة كان فيها، من الآية التالية. ومن أتمّها فالسورة التي بعدها. */
function startHifz(before: Range | null, d: Direction): Range | null {
  if (before?.unit !== "surah") return null;
  const end = reachedEnd(before);
  const n = frontier(before, d) + (end ? step(d) : 0);
  return inMushaf(n) ? opening(n, end === false ? before.toAyah! + 1 : 1) : null;
}

/** المراجعة: السورة المتوقعة من نمطه، أو أول ما يراجعه في اتجاهه. */
function startReview(history: readonly StoredRecord[], d: Direction): Range | undefined {
  const r = suggestedReview(history, d);
  return r?.unit === "surah" ? opening(d === "forward" ? r.from : r.to, r.from === r.to ? r.fromAyah : 1) : undefined;
}

/**
 * ما تُفتح عليه البطاقة: السورة وآية البداية معبأتان، وآية النهاية للمشرف وحده. فلا يُرفع إتمام لم يقله.
 * والتقدير من الأسبوع السابق (R10)، والمنقطع غائب حتى يقول المشرف غير ذلك.
 */
export function startEntry(s: StudentDTO, history: readonly StoredRecord[], meetingDays: number): DraftEntry {
  const e: DraftEntry = {
    absenceDays: 0, excuseDays: 0, grade: history[0]?.grade ?? "", note: "",
    hifz: startHifz(beforeOf(s, history), s.direction), review: startReview(history, s.direction),
  };
  return s.status === "dropout" ? { ...e, absenceDays: meetingDays, ...absentEntry(history, s.direction, s.baseline) } : e;
}

/** «لم يتقدّم»: يبقى حيث كان. */
export const stayed = (before: Range, d: Direction): Range => prefillHifz(before, d);

/** تغيير عدد أيام الغياب. من غاب الأسبوع كله يبقى حفظه حيث هو، ومن عاد عن ذلك تعود بطاقته كما فُتحت. */
export function withMissed(
  e: DraftEntry, days: number, excused: boolean, meetingDays: number, s: StudentDTO, history: readonly StoredRecord[],
): DraftEntry {
  const next = { ...e, absenceDays: excused ? 0 : days, excuseDays: excused ? days : 0 };
  const was = missedDays(e) >= meetingDays, now = days >= meetingDays;
  if (now && !was) {
    const a = absentEntry(history, s.direction, s.baseline);
    return { ...next, review: null, hifz: a.hifz ?? e.hifz, regressionConfirmed: false };
  }
  if (was && !now) {
    const { hifz, review } = startEntry({ ...s, status: "regular" }, history, meetingDays);
    return { ...next, hifz, review };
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
