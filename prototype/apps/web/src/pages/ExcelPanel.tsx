// العمل بقالب Excel (ق-04، ج-7): ينزَّل معبأً، ويُرفع بعد تعديله. يحتاج اتصالاً، والواجهة هي مسار العمل دونه.
import { useState } from "react";
import type { WeekErrorDetail, WeekResult } from "@alshifa/domain";
import { ApiFailure, download, errorText, uploadFile } from "../lib/api";
import { refresh } from "../lib/sync";
import { Notice, Sheet } from "../components/ui";

export function ExcelPanel({ open, onClose, circleId, week, onDone }: {
  open: boolean; onClose: () => void; circleId: number; week: string; onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<WeekErrorDetail[]>([]);
  const [regressions, setRegressions] = useState<{ row: number; studentId: number; name: string }[]>([]);

  const reset = () => { setError(null); setDetails([]); setRegressions([]); };

  async function send(confirm: number[] = []) {
    if (!file) return;
    reset();
    setBusy(true);
    try {
      await uploadFile<WeekResult>(`/weeks/${circleId}/${week}/import`, file, {
        idempotencyKey: crypto.randomUUID(), confirm: confirm.join(","),
      });
      await refresh();
      onDone();
    } catch (e) {
      setError(errorText(e));
      if (e instanceof ApiFailure) {
        const regs = (e.extra.regressions as typeof regressions | undefined) ?? [];
        setRegressions(regs);
        setDetails(regs.length ? [] : e.details);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} title="العمل بقالب Excel" onClose={onClose}>
      <ol className="steps">
        <li>
          <p>نزّل قالب هذا الأسبوع: الطلاب بترتيب الدفتر، ومعبأ بآخر ما وصلوا إليه.</p>
          <button className="btn btn-quiet" disabled={busy} onClick={() => download(`/weeks/${circleId}/${week}/template.xlsx`).catch((e) => setError(errorText(e)))}>
            تنزيل القالب
          </button>
        </li>
        <li>
          <p>عدّل الخانات الملونة فقط في Excel، ثم احفظ الملف.</p>
        </li>
        <li>
          <p>ارفع الملف. يُحفظ كما لو أدخلته هنا، ورفعه ثانية يستبدل الأول.</p>
          <input className="input" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} />
          <button className="btn btn-primary" disabled={!file || busy} onClick={() => send()}>
            {busy ? "جارٍ الرفع…" : "رفع الملف"}
          </button>
        </li>
      </ol>
      {error && (
        <Notice tone="error">
          {error}
          {details.length > 0 && <ul className="row-errors">{details.map((d, i) => <li key={i}>{d.message}</li>)}</ul>}
        </Notice>
      )}
      {regressions.length > 0 && (
        <div className="confirm-box">
          <ul className="row-errors">{regressions.map((r) => <li key={r.studentId}>السطر {r.row}: {r.name}</li>)}</ul>
          <button className="btn btn-primary" disabled={busy} onClick={() => send(regressions.map((r) => r.studentId))}>
            أؤكد التراجع وأرفع الملف
          </button>
        </div>
      )}
    </Sheet>
  );
}
