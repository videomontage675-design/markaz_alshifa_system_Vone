// طباعة الصفحة، أو تنزيل جدولها بصيغة Excel: في الإحصاء وقوائم الطلاب والتقارير.
import { useState } from "react";
import { flushSync } from "react-dom";
import { downloadTable, errorText } from "../lib/api";
import { Notice } from "./ui";

export interface Table { title: string; sub: string; columns: string[]; rows: (string | number)[][] }

export function Share({ table, beforePrint }: { table?: () => Table; beforePrint?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const excel = async () => {
    setBusy(true); setError(null);
    try { await downloadTable(table!()); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <>
    <p className="print-only">مركز الشفاء لتعليم القرآن الكريم وعلومه. طُبع في {new Date().toLocaleDateString("ar", { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" })}.</p>
    <div className="group no-print">
      <div className="request-actions">
        <button className="btn btn-quiet" onClick={() => { if (beforePrint) flushSync(beforePrint); window.print(); }}>طباعة أو PDF</button>
        {table && <button className="btn btn-quiet" disabled={busy} onClick={excel}>{busy ? "جارٍ التنزيل…" : "ملف Excel"}</button>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
    </>
  );
}
