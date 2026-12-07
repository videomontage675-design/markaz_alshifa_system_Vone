// صفحات الإدارة التي تُحسب من الكشوف: التحميل، والخطأ، وانقطاع الاتصال في مكان واحد.
import type { ReactNode } from "react";
import type { Model } from "../lib/stats";
import { useModel } from "../lib/useInsights";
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
