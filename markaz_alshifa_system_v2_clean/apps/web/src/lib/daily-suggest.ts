// بداية التسميع المقترحة: بعد آخر موضع سمّعه الطالب من النوع نفسه، باتجاه حفظه.
import { ayahCount, type Direction, type Range } from "@alshifa/domain";

export function nextStart(last: Range, direction: Direction): Range {
  const step = direction === "forward" ? 1 : -1;
  const reached = direction === "forward" ? last.to : last.from;
  if (last.unit !== "surah") {
    const max = last.unit === "page" ? 604 : 30;
    const n = Math.min(max, Math.max(1, reached + step));
    return { unit: last.unit, from: n, to: n };
  }
  // السورة لم تكتمل: من الآية التالية فيها. وإلا فأول السورة التالية
  const partial = last.from === last.to && last.toAyah !== undefined && last.toAyah < ayahCount(last.from);
  const surah = partial ? last.from : Math.min(114, Math.max(1, reached + step));
  const ayah = partial ? last.toAyah! + 1 : 1;
  return { unit: "surah", from: surah, to: surah, fromAyah: ayah, toAyah: ayah };
}
