// البيانات المرجعية: السور الـ114 بترتيب المصحف، والأجزاء الثلاثون (§6: «الاختيار لا الكتابة»).
import { normalizeArabic } from "./names";

export const SURAHS: readonly string[] = [
  "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس",
  "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه",
  "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم",
  "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر",
  "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق",
  "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة",
  "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج",
  "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس",
  "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد",
  "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات",
  "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر",
  "المسد", "الإخلاص", "الفلق", "الناس",
];

export const SURAH_COUNT = 114;
export const JUZ_COUNT = 30;

export type Unit = "surah" | "juz";

export function unitMax(unit: Unit): number {
  return unit === "surah" ? SURAH_COUNT : JUZ_COUNT;
}

export function surahName(n: number): string {
  const name = SURAHS[n - 1];
  if (!name) throw new RangeError(`رقم سورة غير صحيح: ${n}`);
  return name;
}

export function unitLabel(unit: Unit, n: number): string {
  return unit === "surah" ? surahName(n) : `الجزء ${n}`;
}

const keys = SURAHS.map((name, i) => {
  const full = normalizeArabic(name);
  const bare = full.startsWith("ال") ? full.slice(2) : full;
  return { n: i + 1, full, bare };
});

/** بحث بأول الحروف (§6): «ملك» تجد «الملك»، والرقم يجد السورة برقمها. */
export function searchSurahs(query: string): number[] {
  const q = normalizeArabic(query);
  if (!q) return keys.map((k) => k.n);
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    return n >= 1 && n <= SURAH_COUNT ? [n] : [];
  }
  return keys.filter((k) => k.full.startsWith(q) || k.bare.startsWith(q)).map((k) => k.n);
}
