// «تقدم الحفظ» في تقرير الداعمين (ق-12، س-3): عدد الأجزاء المكتملة.
// [افتراض: س-3 لم يُحسم بعد] اخترنا «الأجزاء المكتملة» لأنه لا يحتاج إلى جدول صفحات، ويُستبدل إن اختارت المديرة الصفحات.
//
// حدود الأجزاء بالسور (مصحف المدينة): السورة التي يبدأ فيها الجزء والتي ينتهي فيها.
// والحساب محافظ: الجزء الذي ينتهي أو يبدأ في وسط سورة لا يُعدّ مكتملاً حتى تُحفظ تلك السورة كلها.
import type { Direction, Range } from "./memorization";
import { frontier, reachedEnd } from "./memorization";
import { JUZ_COUNT } from "./quran";
import type { Unit } from "./units";

/** [سورة البداية، سورة النهاية] لكل جزء من 1 إلى 30. */
export const JUZ_SURAH_BOUNDS: readonly (readonly [number, number])[] = [
  [1, 2], [2, 2], [2, 3], [3, 4], [4, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9],
  [9, 11], [11, 12], [12, 14], [15, 16], [17, 18], [18, 20], [21, 22], [23, 25], [25, 27], [27, 29],
  [29, 33], [33, 36], [36, 39], [39, 41], [41, 45], [46, 51], [51, 57], [58, 66], [67, 77], [78, 114],
];

/** أول صفحة لكل جزء في مصحف المدينة ذي الصفحات الـ604. */
const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
] as const;

/**
 * عدد الأجزاء المكتملة للطالب من موضع حفظه.
 * - من البقرة (forward): حُفظ من أول المصحف حتى «إلى».
 * - من الناس (backward): حُفظ من «من» حتى آخر المصحف.
 */
export function completedJuz(position: Range, direction: Direction): number {
  // سورة لم تكتمل آياتها لا تُحسب محفوظة (ADR-0008)
  const f = frontier(position, direction) + (reachedEnd(position) === false ? (direction === "forward" ? -1 : 1) : 0);
  return COMPLETED_JUZ[position.unit](f, direction);
}

/**
 * لكل وحدة طريقتها في عدّ الأجزاء المكتملة من «حدّ التقدم». السجل شامل (Record<Unit>):
 * وحدة جديدة لا تُبنى حتى تُضاف طريقتها هنا، فلا يحسب تقرير الداعمين صفراً بصمت.
 */
const COMPLETED_JUZ: Record<Unit, (frontier: number, direction: Direction) => number> = {
  juz: (f, direction) => (direction === "forward" ? f : JUZ_COUNT - f + 1),
  surah: (f, direction) => JUZ_SURAH_BOUNDS.filter(([start, end]) => (direction === "forward" ? f >= end : f <= start)).length,
  page: (f, direction) => JUZ_START_PAGES.filter((start, index) => {
    const end = JUZ_START_PAGES[index + 1] ? JUZ_START_PAGES[index + 1]! - 1 : 604;
    return direction === "forward" ? f >= end : start >= f;
  }).length,
};
