// طباعة التقرير، أو تنزيله بصيغة Excel: المحتوى واحد (ReportDoc) والشكل واحد.
import { useState } from "react";
import type { ReportDoc } from "@alshifa/domain";
import { downloadTable, errorText } from "../lib/api";
import { Paper } from "./Paper";
import { Notice } from "./ui";

/** excel: للمديرة والمشرف، كما في الخادم. */
export function Share({ doc, excel = true }: { doc: ReportDoc; excel?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setError(null);
    try { await downloadTable(doc); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <div className="group">
      <Paper doc={doc} />
      <div className="request-actions">
        <button className="btn btn-quiet" onClick={() => window.print()}>طباعة أو PDF</button>
        {excel && doc.columns.length > 0 && <button className="btn btn-quiet" disabled={busy} onClick={save}>{busy ? "جارٍ التنزيل…" : "ملف Excel"}</button>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
