// ما تشترك فيه شاشات مسؤول النظام: تنفيذ إجراء برسالته، ومفتاح التشغيل، وزر الحفظ الثابت.
import { useState, type FormEvent, type ReactNode } from "react";
import { errorText } from "../../lib/api";
import { refresh } from "../../lib/sync";
import { Notice } from "../../components/ui";

/** تنفيذ إجراء ثم تحديث بيانات الجهاز، برسالة نجاح أو خطأ. */
export function useAction() {
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string): Promise<boolean> => {
    setBusy(true); setMsg(null);
    try { await fn(); await refresh(); setMsg({ tone: "ok", text: ok }); return true; }
    catch (e) { setMsg({ tone: "error", text: errorText(e) }); return false; }
    finally { setBusy(false); }
  };
  const note = msg && <Notice tone={msg.tone}>{msg.text}</Notice>;
  return { run, busy, note };
}

export function Inline({ onSubmit, children, label, disabled }: { onSubmit: () => void; children: ReactNode; label: string; disabled?: boolean }) {
  return (
    <form className="inline-form" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>
      {children}
      <button className="btn btn-primary" disabled={disabled}>{label}</button>
    </form>
  );
}

/** مفتاح تشغيل بسطر كامل يُلمس (44px فأكثر): الاسم، وسطر ثانٍ اختياري، والمفتاح. */
export function SwitchRow({ label, sub, on, onChange, disabled, differs }: {
  label: string; sub?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; differs?: boolean;
}) {
  return (
    <li>
      <label className="switch-row">
        <span className="decide-text"><b>{label}</b>{sub && <small>{sub}</small>}</span>
        {differs && <span className="differs" aria-label="يختلف عن دوره" />}
        <button type="button" role="switch" className="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />
      </label>
    </li>
  );
}

/** زر الحفظ الوحيد في الصفحة، ثابت أسفلها. */
export function SaveBar({ label = "حفظ", busy, disabled, onSave }: { label?: string; busy?: boolean; disabled?: boolean; onSave: () => void }) {
  return (
    <div className="save-bar">
      <button type="button" className="btn btn-primary" disabled={busy || disabled} onClick={onSave}>{busy ? "جارٍ الحفظ…" : label}</button>
    </div>
  );
}
