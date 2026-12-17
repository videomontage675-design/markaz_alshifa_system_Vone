// تحويل النص الحر في الكشوف القديمة وخانات Excel إلى الصيغة الموحدة (§6، ASR-15).
// القاعدة: ما لا يُفهم بيقين يُعاد null، فيعرضه النظام على المشرف ليختاره بنفسه، ولا يُخمَّن.
import type { Range } from "./memorization";
import { normalizeArabic } from "./names";
import { JUZ_COUNT, SURAHS, SURAH_COUNT } from "./quran";
import type { Unit } from "./units";

const surahIndex = new Map<string, number>();
SURAHS.forEach((name, i) => {
  const full = normalizeArabic(name);
  surahIndex.set(full, i + 1);
  if (full.startsWith("ال")) surahIndex.set(full.slice(2), i + 1);
});
// أسماء شائعة أخرى للسور
for (const [alias, n] of [["تبارك", 67], ["عم", 78], ["الانسان", 76], ["الدهر", 76], ["الاسراء", 17], ["بني اسرائيل", 17],
  ["غافر", 40], ["المومن", 40], ["فصلت", 41], ["السجده", 32], ["الم السجده", 32], ["الشرح", 94], ["الانشراح", 94],
  ["المسد", 111], ["تبت", 111], ["الاخلاص", 112], ["الكافرون", 109], ["محمد", 47], ["القتال", 47]] as const) {
  surahIndex.set(normalizeArabic(alias), n);
}

/** رقم السورة من اسمها بمطابقة كاملة (بعد التطبيع)، أو من رقمها. */
export function surahByName(text: string): number | null {
  const t = normalizeArabic(text).replace(/^سوره\s+/, "");
  if (/^\d+$/.test(t)) {
    const n = Number(t);
    return n >= 1 && n <= SURAH_COUNT ? n : null;
  }
  return surahIndex.get(t) ?? null;
}

const UNITS = ["", "الاول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع"];
const ordinals = new Map<string, number>();
UNITS.forEach((u, i) => { if (u) ordinals.set(u, i); });
ordinals.set("العاشر", 10);
ordinals.set("الحادي عشر", 11);
for (let i = 2; i <= 9; i++) ordinals.set(`${UNITS[i]} عشر`, 10 + i);
for (const t of ["العشرون", "العشرين"]) {
  ordinals.set(t, 20);
  ordinals.set(`الحادي و${t}`, 21);
  for (let i = 2; i <= 9; i++) ordinals.set(`${UNITS[i]} و${t}`, 20 + i);
}
ordinals.set("الثلاثون", 30);
ordinals.set("الثلاثين", 30);
const JUZ_NAMES: Record<string, number> = { "عم": 30, "تبارك": 29, "قد سمع": 28 };

function juzNumber(text: string): number | null {
  const t = normalizeArabic(text);
  const n = /^\d+$/.test(t) ? Number(t) : (ordinals.get(t) ?? JUZ_NAMES[t] ?? null);
  return n !== null && n >= 1 && n <= JUZ_COUNT ? n : null;
}

const STRIP = /^(حفظ|مراجعه|المراجعه|الحفظ)\s*[:：]?\s*/;

/**
 * يفهم الصيغ الواردة في §6: «الروم»، «سورة طه»، «من الملك إلى القلم»، «النبأ - الناس»،
 * «الجزء الثاني»، «جزء 2»، «جزء عم»، «15 أجزاء» (= من الجزء 1 إلى 15)، «من الجزء 1 إلى الجزء 3».
 */
export function parseLegacyRange(input: string): Range | null {
  let t = normalizeArabic(input).replace(/[.،,]/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(STRIP, "");
  if (!t) return null;

  // «15 أجزاء» أو «15 جزء»
  const count = /^(\d+)\s+(اجزاء|جزء|جزءا)$/.exec(t);
  if (count) {
    const n = Number(count[1]);
    return n >= 1 && n <= JUZ_COUNT ? { unit: "juz", from: 1, to: n } : null;
  }

  // مدى: «من X إلى Y» أو «X - Y»
  const m = /^(?:من\s+)?(.+?)\s*(?:\s(?:الي|حتي)\s|-|–|—)\s*(.+)$/.exec(t);
  if (m) {
    const a = single(m[1]!.trim());
    const b = single(m[2]!.trim(), a?.unit);
    if (!a || !b || a.unit !== b.unit) return null;
    const [from, to] = a.n <= b.n ? [a.n, b.n] : [b.n, a.n];
    return { unit: a.unit, from, to };
  }
  const one = single(t);
  return one ? { unit: one.unit, from: one.n, to: one.n } : null;
}

function single(text: string, hint?: Unit): { unit: Unit; n: number } | null {
  const juz = /^(?:ال)?جزء\s+(.+)$/.exec(text);
  if (juz) {
    const n = juzNumber(juz[1]!);
    return n ? { unit: "juz", n } : null;
  }
  if (hint === "juz") {
    const n = juzNumber(text);
    if (n) return { unit: "juz", n };
  }
  const s = surahByName(text);
  return s ? { unit: "surah", n: s } : null;
}

/** موضع في خانة «من» أو «إلى» في Excel */
export interface Place { unit: Unit; n: number; ayah?: number }

/**
 * خانة «من» أو «إلى»: «عبس 42»، أو «عبس»، أو «الجزء 30»، أو «لا مراجعة» (R14).
 * start: ما في «من»، فيُكتب في «إلى» رقم الآية وحده.
 */
export function parsePlaceCell(text: string, start?: Place): Place | "none" | null {
  const t = normalizeArabic(text).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/^سوره\s+/, "");
  if (t === "لا مراجعه" || t === "لا يوجد") return "none";
  if (/^\d+$/.test(t)) {
    if (start?.unit === "surah") return { unit: "surah", n: start.n, ayah: Number(t) };
    const juz = start ? juzNumber(t) : null;
    return juz ? { unit: "juz", n: juz } : null;
  }
  if (/^(?:ال)?جزء\s/.test(t)) return single(t);
  const m = /^(.*?[^\d\s])\s*(\d+)$/.exec(t);
  const n = surahByName(m ? m[1]!.replace(/\s(?:ال)?ايه$/, "") : t);
  return n ? { unit: "surah", n, ...(m && { ayah: Number(m[2]) }) } : null;
}
