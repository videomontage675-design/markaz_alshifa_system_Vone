import { useState, type FormEvent } from "react";
import { api, ApiFailure, Offline, type User } from "../lib/api";

export function Login({ onLogin, expired, username: known }: { onLogin: (token: string, user: User) => void; expired?: boolean; username?: string }) {
  const [username, setUsername] = useState(known ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ token: string; user: User }>("/auth/login", { body: { username, password } });
      onLogin(r.token, r.user);
    } catch (err) {
      setError(
        err instanceof Offline
          ? "لا يوجد اتصال. يحتاج الدخول أول مرة إلى اتصال، ثم يعمل النظام دونه."
          : err instanceof ApiFailure ? err.message : "تعذّر الدخول. أعد المحاولة.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="login-card">
        <div className="login-brand">
          <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="شعار مركز الشفاء لتعليم القرآن الكريم وعلومه" width={96} height={96} />
          <h1>متابعة الحلقات</h1>
          <p>مركز الشفاء لتعليم القرآن الكريم وعلومه</p>
        </div>

        <form className="login-form" onSubmit={submit} noValidate>
          {expired && !error && <div className="notice notice-info" role="status">انتهت الجلسة. سجّل الدخول من جديد، وكل ما في الجهاز من مسودات وأسابيع باقٍ.</div>}
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          <div className="field">
            <label htmlFor="username">اسم المستخدم</label>
            <input id="username" className="input ltr" autoComplete="username" autoCapitalize="none"
              spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="password">كلمة المرور</label>
            <input id="password" className="input ltr" type="password" autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy || !username || !password}>
            {busy ? "جارٍ الدخول…" : "دخول"}
          </button>
        </form>
        <p className="version">النسخة <bdi className="num">{__APP_VERSION__}</bdi></p>
      </div>
    </main>
  );
}
