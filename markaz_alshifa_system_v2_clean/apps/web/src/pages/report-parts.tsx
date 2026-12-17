// ما تشترك فيه صفحات التقارير: قائمة الأشهر، والطباعة، وتنبيه النسخة المحفوظة دون اتصال.
import { currentMonth, previousMonth } from "@alshifa/domain";
import { shortStamp } from "../lib/format";
import { Notice } from "../components/ui";

export const months = (n: number) => {
  const out = [previousMonth(currentMonth())];
  while (out.length < n) out.push(previousMonth(out.at(-1)!));
  return [currentMonth(), ...out];
};

export const printPage = () => window.print();

export const Stale = ({ at }: { at: string | null }) => (at ? <Notice>دون اتصال: هذه آخر نسخة محفوظة ({shortStamp(at)}).</Notice> : null);
