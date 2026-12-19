import { useState, type FormEvent } from "react";
import { api, errorText } from "../lib/api";

export function ChangePassword({ onChanged, required = false }: { onChanged: () => void | Promise<void>; required?: boolean }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("كلمة المرور يجب ألا تقل عن 8 أحرف.");
    if (password !== confirm) return setError("كلمتا المرور غير متطابقتين.");
    setBusy(true);
    try {
      await api("/auth/change-password", { method: "POST", body: { password } });
      await onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <div className="login-card">
        <h1>تغيير كلمة المرور</h1>
        <p className="sub">{required ? "يجب تغيير كلمة المرور المؤقتة قبل فتح النظام." : "اختر كلمة مرور جديدة لحسابك."}</p>
        <form className="login-form" onSubmit={submit}>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          <label className="field"><span>كلمة المرور الجديدة</span>
            <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="field"><span>تأكيد كلمة المرور</span>
            <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          <button className="btn btn-primary" disabled={busy || !password || !confirm}>
            {busy ? "جارٍ الحفظ…" : "حفظ والدخول"}
          </button>
        </form>
      </div>
    </main>
  );
}
