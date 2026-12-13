// صفحات الإدارة التي تُحسب من الكشوف: التحميل، والخطأ، وانقطاع الاتصال في مكان واحد.
import type { ReactNode } from "react";
import { spanText } from "@alshifa/domain";
import { withRange, type Model } from "../lib/stats";
import { useModel, useRangeModel } from "../lib/useInsights";
import { useSync } from "../lib/sync";
import { shortStamp } from "../lib/format";
import { Notice } from "./ui";

export function ModelGate({ children }: { children: (m: Model) => ReactNode }) {
  const { model, error, staleAt } = useModel();
  if (!model) return error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ حساب الأرقام…</p>;
  return (
    <>
      {staleAt && <Notice>دون اتصال: هذه آخر أرقام محفوظة ({shortStamp(staleAt)}).</Notice>}
      {children(model)}
    </>
  );
}

/** النموذج لفترة يختارها المستخدم (R25): أسابيعها والفترة السابقة لها من الخادم. */
export function RangeGate({ weeks, name, children }: { weeks: string[]; name: string; children: (m: Model) => ReactNode }) {
  const { model, error } = useRangeModel(weeks);
  const { data } = useSync();
  if (!model || !data) return error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ حساب الأرقام…</p>;
  return <>{children(withRange(model, weeks, name, spanText(weeks[0]!, weeks.at(-1)!, data.settings.study_last_day)))}</>;
}
