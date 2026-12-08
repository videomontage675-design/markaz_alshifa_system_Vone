// الشكل الموحد لكل ملف Excel ينزّله النظام (ADR-0012): ترويسة المركز، ثم بيانات الكشف، ثم جدول بعناوين مقسّمة، ثم الخلاصة والتوقيع.
// المحتوى في excel.ts، وهنا الشكل وحده. الألوان من apps/web/src/styles/tokens.css.
import type ExcelJS from "exceljs";
import { LOGO_PNG } from "./excel-logo";

const C = {
  ink: "FF241A12", brown: "FF463324", gold: "FFC9A55A", gold2: "FFE4CC8E", cream: "FFF7F1E6", cream2: "FFEFE6D4",
  zebra: "FFFAF5EA", line: "FFCDBB98", muted: "FF6B5A4A", white: "FFFFFFFF",
};
const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const edge = (argb: string, style: ExcelJS.BorderStyle = "thin") => ({ style, color: { argb } });
const box = (argb: string) => ({ top: edge(argb), bottom: edge(argb), left: edge(argb), right: edge(argb) });
const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: "Arial", size: 11, color: { argb: C.ink }, ...o });
const align = (horizontal: "center" | "right" = "center"): Partial<ExcelJS.Alignment> =>
  ({ horizontal, vertical: "middle", wrapText: true, readingOrder: "rtl", ...(horizontal === "right" && { indent: 1 }) });

export interface Col { title: string; width: number; text?: boolean; bold?: boolean }
export interface Group { title: string; cols: Col[] }

/** الحفظ والمراجعة: عنوان واحد تحته خليتان. */
export const fromTo = (title: string): Group => ({ title, cols: [{ title: "من", width: 16, bold: true }, { title: "إلى", width: 16, bold: true }] });

/** عرض الملف لا يقل عنه، فلا تضيق الترويسة بجدول من عمودين */
const MIN_WIDTH = 90;

export interface Official {
  ws: ExcelJS.Worksheet;
  /** صف العناوين الأخير، ثم أول صف للبيانات */
  headRow: number;
  first: number;
  /** صفوف البيانات بحدودها وألوانها المتبادلة */
  rows(values: ExcelJS.CellValue[][]): void;
  /** سطر بعرض الجدول تحت البيانات. يعيد رقمه */
  summary(value: ExcelJS.CellValue): number;
  note(text: string): number;
  signatures(who: readonly string[]): number;
}

export function officialSheet(wb: ExcelJS.Workbook, name: string, o: {
  title: string; sub: string; info?: [string, string | number][]; note?: string; columns: (Col | Group)[];
}): Official {
  wb.creator = "مركز الشفاء";
  const leaves = o.columns.flatMap((c) => ("cols" in c ? c.cols : [c]));
  const n = leaves.length;
  const total = leaves.reduce((sum, c) => sum + c.width, 0);
  const scale = Math.max(1, MIN_WIDTH / total);
  const width = total * scale;
  const ws = wb.addWorksheet(name);
  leaves.forEach((c, i) => { ws.getColumn(i + 1).width = c.width * scale; });

  /** خانة ممتدة على أعمدة، بتنسيق واحد لكل ما تحتها */
  const span = (r1: number, c1: number, r2: number, c2: number, value: ExcelJS.CellValue, style: Partial<ExcelJS.Style>) => {
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) Object.assign(ws.getCell(r, c), style);
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    ws.getCell(r1, c1).value = value;
  };
  /** ارتفاع نص قد يطول عن سطر */
  const tall = (text: string, one: number) => one * Math.max(1, Math.ceil((text.length * 1.05) / width));

  // الترويسة
  const lines: [string, number, Partial<ExcelJS.Font>][] = [
    ["مركز الشفاء لتعليم القرآن الكريم وعلومه", 26, { size: 16, bold: true, color: { argb: C.gold2 } }],
    [o.title, 24, { size: 14, bold: true, color: { argb: C.white } }],
    [o.sub, tall(o.sub, 20), { color: { argb: C.cream } }],
  ];
  lines.forEach(([text, height, f], i) => {
    span(i + 1, 1, i + 1, n, text, { font: font(f), alignment: align(), fill: fill(C.brown), ...(i === 2 && { border: { bottom: edge(C.gold, "thick") } }) });
    ws.getRow(i + 1).height = height;
  });
  const logo = wb.addImage({ base64: LOGO_PNG, extension: "png" });
  // الإزاحة بوحدة EMU (‏9525 للنقطة): لا تتغير بعرض العمود الأول
  ws.addImage(logo, { tl: { nativeCol: 0, nativeColOff: 8 * 9525, nativeRow: 0, nativeRowOff: 4 * 9525 } as ExcelJS.Anchor, ext: { width: 84, height: 84 } });

  // البيانات: ثلاث في الصف، على أثلاث متقاربة العرض
  const cuts = [0];
  let acc = 0;
  leaves.forEach((c, i) => { acc += c.width; if (cuts.length < 3 && acc >= (total * cuts.length) / 3) cuts.push(i + 1); });
  cuts.push(n);
  /** خانات الصف على أثلاثه. والجدول القليل الأعمدة لا أثلاث فيه: تُكتب كلها في خانة واحدة بعرضه */
  const split = cuts.length === 4 && cuts.every((x, i) => !i || x > cuts[i - 1]!) && n > 4;
  const thirds = (r: number, cells: (ExcelJS.RichText[] | null)[], style: Partial<ExcelJS.Style>) => {
    if (split) return cells.forEach((c, k) => span(r, cuts[k]! + 1, r, cuts[k + 1]!, c && { richText: c }, style));
    const gap: ExcelJS.RichText = { text: "          " };
    span(r, 1, r, n, { richText: cells.flatMap((c, i) => (c ? [...(i && cells[i - 1] ? [gap] : []), ...c] : [])) }, style);
  };
  ws.getRow(4).height = 6;
  let r = 5;
  const info = o.info ?? [];
  for (let i = 0; i < info.length; i += 3, r++) {
    thirds(r, [0, 1, 2].map((k) => {
      const pair = info[i + k];
      return pair ? [{ text: `${pair[0]}:  `, font: font({ color: { argb: C.muted } }) }, { text: String(pair[1]), font: font({ bold: true }) }] : null;
    }), { alignment: align("right"), fill: fill(C.cream), border: box(C.line) });
    ws.getRow(r).height = 21;
  }
  if (o.note) {
    span(r, 1, r, n, o.note, { font: font({ color: { argb: C.muted } }), alignment: align("right"), fill: fill(C.cream), border: box(C.line) });
    ws.getRow(r++).height = tall(o.note, 18) + 4;
  }
  if (r > 5) ws.getRow(r++).height = 6;

  // عناوين الجدول: سطر، أو سطران إن كان فيها عنوان مقسّم
  const top = r;
  const headRow = o.columns.some((c) => "cols" in c) ? top + 1 : top;
  const head = (main: boolean): Partial<ExcelJS.Style> => ({
    font: font({ bold: true, color: { argb: main ? C.white : C.brown } }), alignment: align(), fill: fill(main ? C.brown : C.cream2), border: box(C.gold),
  });
  /** الأعمدة التي يبدأ عندها قسم، أو يبدأ ما بعده: خط أوضح */
  const starts = new Set<number>();
  let c = 1;
  for (const g of o.columns) {
    if ("cols" in g) {
      starts.add(c);
      span(top, c, top, c + g.cols.length - 1, g.title, head(true));
      for (const x of g.cols) span(headRow, c, headRow, c++, x.title, head(false));
      starts.add(c);
    } else span(top, c, headRow, c++, g.title, head(true));
  }
  for (let i = top; i <= headRow; i++) ws.getRow(i).height = top === headRow ? 26 : 21;

  const first = headRow + 1;
  let next = first;
  ws.views = [{ rightToLeft: true, showGridLines: false, state: "frozen", ySplit: headRow }];
  ws.pageSetup = {
    paperSize: 9, orientation: width > 100 ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 }, printTitlesRow: `${top}:${headRow}`,
  };
  ws.headerFooter = { oddFooter: "&Cصفحة &P من &N" };

  return {
    ws, headRow, first,
    rows(values) {
      values.forEach((v, i) => {
        const row = ws.getRow(next++);
        row.height = 24;
        leaves.forEach((col, k) => {
          const cell = row.getCell(k + 1);
          cell.value = v[k] ?? null;
          // في الورقة من اليمين: left هو بداية الخانة، أي يمينها
          Object.assign(cell, {
            font: font({ bold: col.bold ?? false }), alignment: align(col.text ? "right" : "center"), fill: fill(i % 2 ? C.zebra : C.white),
            border: { ...box(C.line), ...(starts.has(k + 1) && { left: edge(C.gold, "medium") }), ...(starts.has(k + 2) && { right: edge(C.gold, "medium") }) },
          });
        });
      });
    },
    summary(value) {
      span(next, 1, next, n, value, { font: font({ bold: true, color: { argb: C.brown } }), alignment: align(), fill: fill(C.cream2), border: { top: edge(C.gold, "medium"), bottom: edge(C.gold, "medium") } });
      ws.getRow(next).height = 24;
      return next++;
    },
    note(text) {
      span(next, 1, next, n, text, { font: font({ size: 10, color: { argb: C.muted } }), alignment: align("right") });
      ws.getRow(next).height = tall(text, 16) + 4;
      return next++;
    },
    signatures(who) {
      ws.getRow(next++).height = 10;
      // التوقيع الواحد في آخر السطر
      thirds(next, [0, 1, 2].map((k) => {
        const name = who[k - 3 + who.length];
        return name ? [{ text: `${name}: ....................`, font: font({ color: { argb: C.muted } }) }] : null;
      }), { alignment: align() });
      ws.getRow(next).height = 26;
      return next++;
    },
  };
}
