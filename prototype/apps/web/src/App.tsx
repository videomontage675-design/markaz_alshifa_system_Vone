import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, Offline, type Bootstrap, type User } from "./lib/api";
import { clearLocal, loadBootstrap, loadSession, requestPersistence, saveBootstrap, saveSession, type Session } from "./lib/store";
import { Login } from "./pages/Login";
import { Home } from "./pages/Home";
import { shortStamp } from "./lib/format";

type SyncState = { online: boolean; syncedAt?: string };


export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [data, setData] = useState<Bootstrap | null>(null);
  const [sync, setSync] = useState<SyncState>({ online: navigator.onLine });

  // البداية: من الجهاز أولاً، فيعمل التطبيق فوراً ودون اتصال (ق-08)
  useEffect(() => {
    (async () => {
      const [s, b] = await Promise.all([loadSession(), loadBootstrap()]);
      setSession(s ?? null);
      if (b) { setData(b); setSync((x) => ({ ...x, syncedAt: b.syncedAt })); }
    })();
  }, []);

  const refresh = useCallback(async (s: Session) => {
    try {
      const b = await api<Bootstrap>("/sync/bootstrap", { token: s.token });
      await saveBootstrap(b);
      setData(b);
      setSync({ online: true, syncedAt: b.syncedAt });
    } catch (e) {
      if (e instanceof Offline) return setSync((x) => ({ ...x, online: false }));
      if (e instanceof ApiFailure && e.status === 401) {
        // الجلسة انتهت: نطلب الدخول، ولا نمس بيانات الإدخال (ADR-0006)
        setSession(null);
      }
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    void refresh(session);
    const on = () => refresh(session);
    const off = () => setSync((x) => ({ ...x, online: false }));
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [session, refresh]);

  async function handleLogin(token: string, user: User) {
    const s = { token, user };
    await saveSession(s);
    void requestPersistence();
    setSession(s);
  }

  async function logout() {
    if (session) await api("/auth/logout", { token: session.token, method: "POST" }).catch(() => undefined);
    await clearLocal();
    setData(null);
    setSession(null);
  }

  if (session === undefined) return null;
  if (!session) return <Login onLogin={handleLogin} />;

  return (
    <div className="shell">
      <div>
        <div className="demo-ribbon">نسخة العرض: البيانات كلها تجريبية</div>
        <header className="statusbar">
          <div className="who">
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="" width={32} height={32} />
            <strong>{session.user.displayName}</strong>
          </div>
          <span className="sync" data-state={sync.online ? "online" : "offline"} role="status">
            <span className="dot" aria-hidden />
            {sync.online
              ? (sync.syncedAt ? `محدّث ${shortStamp(sync.syncedAt)}` : "جارٍ التحديث…")
              : `دون اتصال${sync.syncedAt ? `، آخر تحديث ${shortStamp(sync.syncedAt)}` : ""}`}
          </span>
          <button className="btn btn-quiet btn-sm" onClick={logout}>خروج</button>
        </header>
      </div>
      <main className="content">
        {data ? <Home user={session.user} data={data} /> : <p className="sub">جارٍ تحميل بياناتك لأول مرة…</p>}
      </main>
    </div>
  );
}
