// سجل وحدات الموضع (نقطة توسع، ADR-0017): السورة والجزء اليوم، والصفحة أو الحزب غداً.
//
// كانت الوحدة اتحاداً ثابتاً "surah" | "juz"، وحدودها (114، 30) مكتوبة في ستة مواضع: الحزمة، وقراءة الطلب في الخادم مرتين،
// والطلاب، وقيود القاعدة، والواجهة. الآن لكل وحدة مواصفة واحدة هنا، ويُشتق منها كل شيء:
//   - إضافة وحدة = سطر هنا + بياناتها المرجعية + سطر في completedJuz (يفرضه المترجم) + صف في position_units (ترحيل) + منتقٍ في الواجهة.
//   - ولا تُفتح وحدة الشهر ولا الحضور ولا الإشعارات ولا الصلاحيات: تمرّر Range كما هو دون أن تقرأ داخله.
import { ayahCount, JUZ_COUNT, SURAH_COUNT, surahName } from "./quran";

export interface UnitSpec {
  /** اسم الوحدة في القوائم: «سورة» */
  label: string;
  /** أكبر رقم في الوحدة (أصغره 1) */
  max: number;
  /** اسم الموضع n: «البقرة»، «الجزء 3» */
  name(n: number): string;
  /** عدد الآيات في الموضع n، إن كانت الوحدة تقبل تحديد الآيات (ADR-0008: السورة وحدها اليوم) */
  ayahs?(n: number): number;
}

export const UNITS = {
  surah: { label: "سورة", max: SURAH_COUNT, name: surahName, ayahs: ayahCount },
  juz: { label: "جزء", max: JUZ_COUNT, name: (n: number) => `الجزء ${n}` },
  page: { label: "صفحة", max: 604, name: (n: number) => `الصفحة ${n}` },
} as const satisfies Record<string, UnitSpec>;

export type Unit = keyof typeof UNITS;
export const UNIT_CODES = Object.keys(UNITS) as Unit[];
export const isUnit = (x: unknown): x is Unit => typeof x === "string" && Object.hasOwn(UNITS, x);

const spec = (u: Unit): UnitSpec => UNITS[u];
export const unitMax = (u: Unit): number => spec(u).max;
export const unitLabel = (u: Unit, n: number): string => spec(u).name(n);
/** الوحدة تقبل أرقام الآيات؟ */
export const unitHasAyahs = (u: Unit): boolean => spec(u).ayahs !== undefined;
/** عدد آيات الموضع، أو undefined إن لم تكن للوحدة آيات. */
export const ayahsIn = (u: Unit, n: number): number | undefined => spec(u).ayahs?.(n);
