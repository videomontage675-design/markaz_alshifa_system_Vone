// دعم القرار (docs/03-design/ux/ux-research-and-ia.md §3): ما يحتاج تدخلاً، والتغيّر عن الأسبوع السابق، وترتيب العرض بحسب الحاجة.
// دوال صرفة بلا واجهة، لتُختبر وحدها. كل عتبة هنا افتراض يُؤكَّد مع المديرة في التجربة.
import { DROP_ALERT, deadlineOf, nowAtCenter, type DashboardBranch, type SubmissionDTO } from "@alshifa/domain";

/** [افتراض] حضور دون 75% يُلوَّن تحذيراً في المقياس. */
/** القيمة الأولية لحد الحضور المنخفض. والحد الفعلي من إعدادات المسؤول: lowOf(settings). */
export const LOW_ATTENDANCE = 0.75;
/** حدّا التنبيه كما ضبطهما المسؤول، كنسبتين (0.75، 0.10). */
export const lowOf = (s: { low_attendance?: number }) => (s.low_attendance ?? LOW_ATTENDANCE * 100) / 100;
export const dropOf = (s: { drop_alert?: number }) => (s.drop_alert ?? DROP_ALERT * 100) / 100;

/** العدد مع المعدود بالعربية الصحيحة: 1، 2، 3–10، 11+. */
export function arCount(n: number, f: { one: string; two: string; few: string; many: string }): string {
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  const t = n % 100;
  return t >= 3 && t <= 10 ? `${n} ${f.few}` : `${n} ${f.many}`;
}

export type AttentionTone = "error" | "warn" | "info";
export interface AttentionItem {
  id: string;
  tone: AttentionTone;
  /** الجملة: ما الحال، بلغة المستخدم */
  title: string;
  /** التفصيل: من وأين */
  detail?: string;
  /** أين يُتخذ القرار */
  href: string;
  /** الفعل على الزر */
  action: string;
}

/** هل حلّ موعد رفع هذا الأسبوع؟ قبله، «لم ترفع» حال طبيعية لا تأخر. */
export function isPastDeadline(week: string, deadline: { weekday: number; time: string }, now = new Date()): boolean {
  return nowAtCenter(now) >= deadlineOf(week, deadline);
}

/** حضور المركز كله: متوسط الفروع موزوناً بعدد طلابها، من الفروع التي رفعت فقط (R9). */
export function centerRate(branches: Pick<DashboardBranch, "students" | "attendanceRate">[]): number | null {
  let w = 0, sum = 0;
  for (const b of branches) {
    if (b.attendanceRate === null || b.students === 0) continue;
    w += b.students;
    sum += b.attendanceRate * b.students;
  }
  return w ? sum / w : null;
}

/** الفرق بالنقاط المئوية، أو null إن غاب أحد الطرفين. */
export function delta(cur: number | null | undefined, prev: number | null | undefined): number | null {
  return cur === null || cur === undefined || prev === null || prev === undefined ? null : cur - prev;
}

/** حضور الحلقة في كل أسبوع من الأسابيع المعطاة (الأقدم أولاً)، وnull للأسبوع غير المرفوع. */
export function circleTrend(submissions: SubmissionDTO[], circleId: number, weeks: string[]): (number | null)[] {
  return weeks.map((w) => submissions.find((s) => s.circleId === circleId && s.weekStart === w)?.attendanceRate ?? null);
}

/** الفروع بحسب الحاجة: الأكثر حلقاتٍ متأخرة، ثم الأدنى حضوراً، ثم الأكثر منقطعين. */
export function byNeed<T extends Pick<DashboardBranch, "notUploaded" | "attendanceRate" | "flagged">>(list: T[], pastDeadline: boolean): T[] {
  return [...list].sort((a, b) =>
    (pastDeadline ? b.notUploaded.length - a.notUploaded.length : 0)
    || (a.attendanceRate ?? -1) - (b.attendanceRate ?? -1)
    || b.flagged - a.flagged);
}

/** قائمة «يحتاج قرارك» لمسؤول النظام: مرتبة بالشدة، وكل بند يقول أين يُتخذ القرار. */
export function managementAttention(input: {
  branches: DashboardBranch[];
  previous: DashboardBranch[] | null;
  pastDeadline: boolean;
  /** حد الهبوط كنسبة؛ الأولي 0.10 */
  drop?: number;
}): AttentionItem[] {
  const out: AttentionItem[] = [];
  const { branches, previous } = input;

  if (input.pastDeadline) {
    for (const b of branches) {
      if (!b.notUploaded.length) continue;
      out.push({
        id: `late-${b.id}`, tone: "error",
        title: `فرع ${b.name}: ${arCount(b.notUploaded.length, { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" })} لم ترفع بعد الموعد`,
        detail: b.notUploaded.map((c) => c.name).join("، "),
        href: `#/branch/${b.id}`, action: "افتح الفرع",
      });
    }
  }

  for (const b of branches) {
    const p = previous?.find((x) => x.id === b.id);
    const d = delta(b.attendanceRate, p?.attendanceRate);
    if (d !== null && Math.round(-d * 100) >= Math.round((input.drop ?? DROP_ALERT) * 100)) {
      out.push({
        id: `drop-${b.id}`, tone: "warn",
        title: `فرع ${b.name}: هبط الحضور ${Math.round(-d * 100)} نقطة عن الأسبوع السابق`,
        detail: `من ${Math.round(p!.attendanceRate! * 100)}% إلى ${Math.round(b.attendanceRate! * 100)}%`,
        href: `#/branch/${b.id}`, action: "افتح الفرع",
      });
    }
  }

  const flagged = branches.reduce((a, b) => a + b.flagged, 0);
  if (flagged > 0) {
    out.push({
      id: "dropouts", tone: "info",
      title: `${arCount(flagged, { one: "طالب واحد منقطع", two: "طالبان منقطعان", few: "طلاب منقطعون", many: "طالباً منقطعاً" })} ${flagged === 1 ? "يحتاج" : "يحتاجون"} متابعة`,
      detail: branches.filter((b) => b.flagged).map((b) => `${b.name} ${b.flagged}`).join(" · "),
      href: "#/dropouts", action: "عرض الأسماء",
    });
  }

  const rank: Record<AttentionTone, number> = { error: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}
