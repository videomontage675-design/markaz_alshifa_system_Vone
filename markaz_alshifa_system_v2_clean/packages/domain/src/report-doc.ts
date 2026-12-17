// وثيقة تقرير: محتوى واحد يُطبع من التطبيق (PDF) ويُنزَّل بصيغة Excel، فلا يختلف المطبوع عن الملف (ADR-0012).

/** عمود، أو عمود تحت عنوان مشترك مثل: الحفظ (من، إلى). المتجاورة بالعنوان نفسه تُضم. */
export type ReportColumn = string | { group: string; title: string };
export type ReportRow = (string | number)[];

export interface ReportSection { heading?: string; columns: ReportColumn[]; rows: ReportRow[] }

export interface ReportDoc extends ReportSection {
  title: string;
  /** سطر قصير تحت العنوان: الفترة أو النطاق */
  sub: string;
  /** بيانات التقرير وأرقامه الرئيسية، ثلاث في الصف */
  info?: [string, string | number][];
  /** خلاصة مكتوبة قبل الجدول */
  note?: string;
  summary?: string;
  /** جداول بعد الجدول الأول. في Excel ورقة لكل منها */
  more?: ReportSection[];
  signatures?: string[];
}

export const SIGN_ALL = ["توقيع المعلم", "توقيع المشرف", "اعتماد الإدارة"];
export const SIGN_MANAGER = ["اعتماد الإدارة"];
export const SERIAL = "م";

/** عناوين الأعمدة مجموعة: كل عنوان مشترك مع ما تحته بترتيبه. */
export function columnGroups(columns: readonly ReportColumn[]): { group: string | null; titles: string[] }[] {
  const out: { group: string | null; titles: string[] }[] = [];
  for (const c of columns) {
    const last = out.at(-1);
    if (typeof c === "string") out.push({ group: null, titles: [c] });
    else if (last?.group === c.group) last.titles.push(c.title);
    else out.push({ group: c.group, titles: [c.title] });
  }
  return out;
}

/** النص الطويل إلى اليمين، والقصير والأرقام في الوسط. والعمود الأول بعد «م» هو الاسم. */
export function columnLooks(s: ReportSection): { text: boolean; bold: boolean }[] {
  const name = s.columns[0] === SERIAL ? 1 : 0;
  return s.columns.map((c, i) => ({
    text: typeof c === "string" && (i === name || s.rows.some((r) => String(r[i]).length > 14)),
    bold: i === name || (typeof c !== "string" && (c.title === "من" || c.title === "إلى")),
  }));
}

/** يضيف عمود «م» في أول الجدول. */
export const numbered = (s: ReportSection): ReportSection => ({ ...s, columns: [SERIAL, ...s.columns], rows: s.rows.map((r, i) => [i + 1, ...r]) });
export const fromToColumns = (group: string): ReportColumn[] => [{ group, title: "من" }, { group, title: "إلى" }];
