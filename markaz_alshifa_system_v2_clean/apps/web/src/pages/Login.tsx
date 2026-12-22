// شاشة الدخول (الشكل 1 «البوابة الهادئة»، 22 ديسمبر 2026): شعار المركز على خلفية الصفحة، ثم حقلان كبيران بأيقونة،
// وزر داكن دائماً. الخطأ تحت حقله، و«نسيت كلمة المرور؟» يفتح نافذة تراسل مسؤول النظام على واتساب.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiFailure, Offline, type User } from "../lib/api";
import { NavIcon } from "../components/Icon";
import { Sheet } from "../components/ui";

const LAST_USER = "alshifa.lastUsername";
const ADMIN_PHONE = "alshifa.adminPhone";
const ARABIC = /[\u0600-\u06FF]/;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* وضع التصفح الخاص */ } } };

export function Login({ onLogin, expired, username: known }: { onLogin: (token: string, user: User) => void; expired?: boolean; username?: string }) {
  const [username, setUsername] = useState(known ?? store.get(LAST_USER) ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const userRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const arabic = ARABIC.test(username);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = username.trim().toLowerCase();
    const missing = { username: !name ? "اكتب اسم المستخدم" : arabic ? "اكتب بالأحرف الإنجليزية" : undefined, password: !password ? "اكتب كلمة المرور" : undefined };
    if (missing.username || missing.password) {
      setErrors(missing);
      (missing.username ? userRef : passRef).current?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const r = await api<{ token: string; user: User }>("/auth/login", { body: { username: name, password } });
      store.set(LAST_USER, name);
      onLogin(r.token, r.user);
    } catch (err) {
      if (err instanceof Offline) setErrors({ form: "لا يوجد اتصال. أول دخول يحتاج اتصالاً." });
      else { setErrors({ password: err instanceof ApiFailure ? err.message : "تعذّر الدخول. أعد المحاولة." }); passRef.current?.select(); }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="login-brand">
        <img src={`${import.meta.env.BASE_URL}logo-512.png`} alt="شعار مركز الشفاء لتعليم القرآن الكريم وعلومه" width={120} height={120} />
        <h1>مركز الشفاء</h1>
        <p>لتعليم القرآن الكريم وعلومه</p>
      </div>

      <form className="login-form" onSubmit={submit} noValidate>
        {expired && !errors.form && <div className="notice notice-info" role="status">انتهت الجلسة، ومسوداتك محفوظة في الجهاز.</div>}
        {errors.form && <div className="notice notice-warn" role="alert">{errors.form}</div>}
        <div className="field">
          <label htmlFor="username">اسم المستخدم</label>
          <div className="login-input">
            <NavIcon name="person" />
            <input id="username" ref={userRef} className="input ltr" autoComplete="username" autoCapitalize="none" autoCorrect="off" inputMode="email"
              spellCheck={false} placeholder="sup.wadi" value={username} aria-invalid={Boolean(errors.username) || arabic} aria-describedby="username-error"
              onChange={(e) => { setUsername(e.target.value); setErrors((x) => ({ ...x, username: undefined })); }} />
          </div>
          <small id="username-error" className="field-error" role={errors.username ? "alert" : undefined}>{errors.username ?? (arabic ? "اكتب بالأحرف الإنجليزية" : "")}</small>
        </div>
        <div className="field">
          <label htmlFor="password">كلمة المرور</label>
          <div className="login-input">
            <NavIcon name="key" />
            <input id="password" ref={passRef} className="input ltr" type={show ? "text" : "password"} autoComplete="current-password"
              value={password} aria-invalid={Boolean(errors.password)} aria-describedby="password-error"
              onChange={(e) => { setPassword(e.target.value); setErrors((x) => ({ ...x, password: undefined })); }} />
            <button type="button" className="login-eye" aria-label="إظهار" aria-pressed={show} onClick={() => setShow(!show)}><NavIcon name={show ? "eye-off" : "eye"} /></button>
          </div>
          <small id="password-error" className="field-error" role={errors.password ? "alert" : undefined}>{errors.password ?? ""}</small>
        </div>
        <button className="btn btn-primary login-submit" type="submit" disabled={busy}>{busy ? "جارٍ الدخول…" : "دخول"}</button>
        <button type="button" className="login-forgot" onClick={() => setForgot(true)}>نسيت كلمة المرور؟</button>
      </form>

      <p className="login-foot"><i aria-hidden />يعمل دون اتصال بعد أول دخول</p>
      {forgot && <Forgot username={username.trim().toLowerCase()} onClose={() => setForgot(false)} />}
    </main>
  );
}

/** نسيت كلمة المرور: لا استرداد ذاتي (لا بريد ولا رسائل). مسؤول النظام يعطي كلمة مؤقتة يغيّرها صاحبها عند دخوله. */
function Forgot({ username, onClose }: { username: string; onClose: () => void }) {
  const [phone, setPhone] = useState<string | null | undefined>(() => store.get(ADMIN_PHONE) ?? undefined);
  // الرقم المحفوظ يكفي دون اتصال، والأحدث من الخادم يحلّ محله
  useEffect(() => {
    api<{ adminPhone: string | null }>("/auth/help").then((r) => {
      setPhone(r.adminPhone);
      if (r.adminPhone) store.set(ADMIN_PHONE, r.adminPhone);
    }).catch(() => setPhone((p) => p ?? null));
  }, []);
  const text = encodeURIComponent(`السلام عليكم، نسيت كلمة المرور في نظام مركز الشفاء.${username ? `\nاسم المستخدم: ${username}` : ""}`);
  return (
    <Sheet open title="نسيت كلمة المرور؟" onClose={onClose}>
      <p className="login-forgot-msg">يعطيك مسؤول النظام كلمة مرور مؤقتة، وتغيّرها أنت عند دخولك.</p>
      {phone ? (
        <a className="btn btn-primary login-wa" href={`https://wa.me/${phone}?text=${text}`} target="_blank" rel="noopener noreferrer">
          <NavIcon name="whatsapp" /> راسل مسؤول النظام</a>
      ) : phone === null ? <p className="sub">اطلب الكلمة من مسؤول النظام مباشرة.</p> : <p className="sub" role="status">جارٍ التحميل…</p>}
    </Sheet>
  );
}
