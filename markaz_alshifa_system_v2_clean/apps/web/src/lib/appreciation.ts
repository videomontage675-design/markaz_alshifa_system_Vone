// عبارة التقدير في رئيسية المعلم: واحدة لليوم كله، وتتبدل غداً. محفوظة في التطبيق فتظهر دون اتصال.
import type { IsoDate } from "@alshifa/domain";

/** النص، ومصدره إن كان آية أو حديثاً. راجع النص والمصدر قبل أي إضافة. */
export const PHRASES: readonly { text: string; source?: string }[] = [
  { text: "خيرُكم مَن تعلَّم القرآنَ وعلَّمه", source: "رواه البخاري" },
  { text: "جزاك الله خيراً على ما تغرسه في القلوب" },
  { text: "﴿وَمَنْ أَحْسَنُ قَوْلًا مِمَّن دَعَا إِلَى اللَّهِ وَعَمِلَ صَالِحًا﴾", source: "فصلت: 33" },
  { text: "كلُّ حرفٍ يقرؤه طلابُك، لك فيه أثر" },
  { text: "مَن دلَّ على خيرٍ فله مِثلُ أجرِ فاعلِه", source: "رواه مسلم" },
  { text: "صبرُك اليوم، حافظٌ غداً" },
  { text: "﴿وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ﴾", source: "القمر: 17" },
  { text: "غرسُك لا يضيع" },
];

export const phraseOfDay = (date: IsoDate) => PHRASES[(Date.parse(date) / 86_400_000) % PHRASES.length]!;

/** «الأحد 20/12/2026»: المعلم يعمل باليوم، لا بالأسبوع. */
export function dayLabel(date: IsoDate): string {
  const [y, m, d] = date.split("-");
  const weekday = new Date(date).toLocaleDateString("ar", { weekday: "long", timeZone: "UTC" });
  return `${weekday} ${d}/${m}/${y}`;
}
