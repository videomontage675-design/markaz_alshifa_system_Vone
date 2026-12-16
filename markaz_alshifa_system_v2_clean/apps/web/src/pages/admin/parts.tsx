// ما تشترك فيه تبويبات الإعداد: تنفيذ إجراء برسالته، ونموذج السطر الواحد.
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
