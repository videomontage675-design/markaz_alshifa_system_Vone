// صياغة الأعداد والأوقات بالعربية الصحيحة.

/** تمييز العدد: 1 حلقة، 2 حلقتان، 3–10 حلقات، 11+ حلقة. */
export function countNoun(n: number, forms: { one: string; two: string; few: string; many: string }): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

export const circlesPhrase = (n: number) =>
  n === 0 ? "لا حلقات" : countNoun(n, { one: "حلقة واحدة", two: "حلقتين", few: "حلقات", many: "حلقة" });

/** الوقت فقط إن كان اليوم، وإلا التاريخ المختصر. أرقام لاتينية (ui-design-principles §3.2). */
export function shortStamp(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit", numberingSystem: "latn" })
    : d.toLocaleDateString("ar", { day: "numeric", month: "short", numberingSystem: "latn" });
}
