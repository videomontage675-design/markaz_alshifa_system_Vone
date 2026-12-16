// العمل بقالب Excel (ق-04، ج-7): ينزَّل معبأً، ويُرفع بعد تعديله. يحتاج اتصالاً، والواجهة هي مسار العمل دونه.
// خطوتان: فحص الملف وعرض ملخصه، ثم الرفع بعد التأكيد، لأن الرفع يقفل الكشف (R16).
import { useState } from "react";
import { shortNames, type WeekErrorDetail, type WeekPreview, type WeekResult } from "@alshifa/domain";
import { ApiFailure, download, errorText, uploadFile } from "../lib/api";
import { refresh } from "../lib/sync";
import { deleteDraft } from "../lib/store";
import { Notice, Sheet } from "../components/ui";
import { WeekSummary } from "../components/WeekSummary";

/** ما فُحص هو ما يُرفع: نسخة من الملف في الذاكرة، ومعها من أُكّد تراجعه. */
interface Checked { file: File; confirm: number[] }

export function ExcelPanel({ open, onClose, circleId, week, female, onDone }: {
  open: boolean; onClose: () => void; circleId: number; week: string; female: boolean; onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<WeekErrorDetail[]>([]);
  const [regressions, setRegressions] = useState<{ row: number; studentId: number; name: string }[]>([]);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [preview, setPreview] = useState<WeekPreview | null>(null);

  const reset = () => { setError(null); setDetails([]); setRegressions([]); setPreview(null); };
  const path = `/weeks/${circleId}/${week}/import`;

  async function run(action: () => Promise<void>) {
    reset();
    setBusy(true);
    try {
      await action();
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

  async function check() {
    if (!file) return;
    let copy: File;
    try {
      copy = new File([await file.arrayBuffer()], file.name, { type: file.type });
    } catch {
      // عُدّل الملف وحُفظ بعد اختياره: المتصفح يمنع قراءته
      setFile(null);
      reset();
      setError("تغيّر الملف بعد اختياره. اختره من جديد.");
      return;
    }
    await inspect({ file: copy, confirm: [] });
  }

  const inspect = (c: Checked) => run(async () => {
    setChecked(c);
    setPreview(await uploadFile<WeekPreview>(path, c.file, { confirm: c.confirm.join(",") }));
  });

  const send = (c: Checked) => run(async () => {
    await uploadFile<WeekResult>(path, c.file, { final: "1", idempotencyKey: crypto.randomUUID(), confirm: c.confirm.join(",") });
    await deleteDraft(circleId, week);
    await refresh();
    onDone();
  });

  if (preview && checked) {
    const names = shortNames(preview.rows.map((r) => ({ id: r.id, fullName: r.name })));
    return (
      <Sheet open={open} title="هل هذا صحيح؟" onClose={onClose} footer={
        <>
          <button className="btn btn-quiet" onClick={reset}>لا، رجوع</button>
          <button className="btn btn-primary" onClick={() => send(checked)}>نعم، ارفع الكشف</button>
        </>
      }>
        {preview.unchanged && <Notice tone="warn"><b>لم يتغير شيء في هذا الملف منذ تنزيله.</b> تأكد أنك اخترت الملف الذي ملأته وحفظته.</Notice>}
        <WeekSummary female={female} rows={preview.rows.map((r) => ({ ...r, name: names.get(r.id)! }))} />
        <p className="sub">بعد الرفع لا يمكنك التعديل.</p>
      </Sheet>
    );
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
          <p>عدّل في Excel ما تغيّر عند كل طالب، ثم احفظ الملف. في «من» و«إلى» اكتب السورة ورقم الآية، مثل: عبس 42.</p>
        </li>
        <li>
          <p>اختر الملف. نفحصه ونعرض لك ملخصه قبل الرفع.</p>
          <input className="input" type="file" aria-label="ملف Excel" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            // يُفرَّغ ليُقبل اختيار الملف نفسه بعد تصحيحه
            onClick={(e) => { e.currentTarget.value = ""; setFile(null); }}
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} />
          <button className="btn btn-primary" disabled={!file || busy} onClick={() => void check()}>
            {busy ? "لحظة…" : "افحص الملف"}
          </button>
        </li>
      </ol>
      {error && (
        <Notice tone={regressions.length ? "warn" : "error"}>
          {error}
          {details.length > 0 && <ul className="row-errors">{details.map((d, i) => <li key={i}>{d.message}</li>)}</ul>}
        </Notice>
      )}
      {regressions.length > 0 && checked && (
        <div className="confirm-box">
          <ul className="row-errors">{regressions.map((r) => <li key={r.studentId}>السطر {r.row}: {r.name}</li>)}</ul>
          <button className="btn btn-primary" disabled={busy} onClick={() => inspect({ ...checked, confirm: regressions.map((r) => r.studentId) })}>
            نعم، التراجع صحيح
          </button>
        </div>
      )}
    </Sheet>
  );
}
