// هيكل التطبيق: الجلسة، والمزامنة، وشريط التحديث، والتنقل. أما أي صفحة تُعرض لأي رابط فمن routes.tsx.
import { Component, useEffect, useState, type ReactNode } from "react";
import { api, setToken, type User } from "./lib/api";
import { clearSession, loadSession, requestPersistence, saveSession, type Session } from "./lib/store";
import { expireInsights, resetInsights } from "./lib/useInsights";
import { reconnect, renewNow, start, stop, useSync, wentOffline } from "./lib/sync";
import { checkForUpdate, typingDone, useUpdateWaiting } from "./lib/update";
import { useRoute, href } from "./lib/router";
import { shortStamp } from "./lib/format";
import { Login } from "./pages/Login";
import { Notice, Sheet } from "./components/ui";
import { NavIcon } from "./components/Icon";
import { navFor, Page, sectionOf } from "./routes";
import { initialOf } from "./pages/Account";
import { ChangePassword } from "./pages/ChangePassword";

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const sync = useSync();
  const route = useRoute();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    void loadSession().catch(() => undefined).then((s) => {
      setSession(s ?? null);
      if (s) void start(s);
    });
    const online = () => void reconnect();
    window.addEventListener("online", online);
    window.addEventListener("offline", wentOffline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", wentOffline); };
  }, []);

  async function handleLogin(token: string, user: User) {
    const s = { token, user };
    await saveSession(s);
    void requestPersistence();
    typingDone();
    setSession(s);
    await start(s);
  }

  async function logout() {
    void api("/auth/logout", { method: "POST" }).catch(() => undefined); // لا ننتظره: الخروج من الجهاز فوري
    await clearSession();
    resetInsights();
    stop();
    setToken(undefined);
    setSession(null);
    setLeaving(false);
    location.hash = "";
  }

  if (session === undefined) return null;
  if (!session || sync.authExpired) {
    return <Login onLogin={handleLogin} expired={sync.authExpired} username={session?.user.username} />;
  }

  const user = session.user;
  const passwordChangeEnabled = sync.data?.settings.password_change_enabled ?? user.passwordChangeEnabled !== false;
  const passwordChanged = async () => {
    const next = { ...session, user: { ...user, mustChangePassword: false } };
    await saveSession(next);
    setSession(next);
    location.hash = href("account");
  };
  if (user.mustChangePassword && passwordChangeEnabled) {
    return <ChangePassword required onChanged={passwordChanged} />;
  }
  const pending = sync.outbox.filter((i) => !i.failed).length + sync.dailyOutbox.filter((i) => !i.failed).length;
  const status = sync.renewing ? { state: "busy", text: "جارٍ التحديث…" } : !sync.online
    ? { state: "offline", text: pending ? `دون اتصال (${pending})` : "دون اتصال" }
    : sync.flushing || sync.dailyFlushing ? { state: "busy", text: "جارٍ الإرسال…" }
      : pending ? { state: "offline", text: `بانتظار الإرسال (${pending})` }
        : { state: "online", text: sync.data ? `محدّث ${shortStamp(sync.data.syncedAt)}` : "جارٍ التحديث…" };
  const section = user.role === "teacher" && ["students", "student", "circle"].includes(route[0] ?? "")
    ? "students" : sectionOf(user.workspace, route[0]);
  const unread = sync.data?.unreadNotifications ?? 0;

  // المعلم: اسمه وحلقته في الشريط بدل اسم التطبيق
  const teacher = user.role === "teacher";
  const circleNames = sync.data?.circles.filter((c) => c.status === "active").map((c) => c.name).join("، ");

  return (
    <div className="shell" data-task={route[0] === "week" || (teacher && route[0] === "day") ? "entry" : undefined}>
      <div className="top">
        <div className="demo-ribbon">نسخة تجريبية · بيانات وهمية</div>
        <UpdateBar entering={route[0] === "week"} />
        <header className="statusbar" data-role={user.role}>
          <a className="who" href={href("")}>
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="" width={40} height={40} />
            <span className="brand-user">
              <strong>{teacher ? user.displayName : "متابعة الحلقات"}</strong>
              <small>{teacher ? circleNames : user.displayName}</small>
            </span>
          </a>
          <button className="sync" data-state={status.state} title="اضغط لتحديث البيانات" onClick={() => { expireInsights(); renewNow(); checkForUpdate(); }}>
            <NavIcon name="refresh" /><span role="status">{status.text}</span>
          </button>
          <a className="bell" href={href("notifications")} aria-current={section === "notifications" ? "page" : undefined}
            aria-label={`الإشعارات${unread ? `، ${unread} جديدة` : ""}`}>
            <NavIcon name="bell" />{unread > 0 && <span className="count num" aria-hidden>{unread > 99 ? "99+" : unread}</span>}
          </a>
          <a className="me" href={href("account")} aria-current={route[0] === "account" ? "page" : undefined}
            aria-label={`حسابي: ${user.displayName}`}>{initialOf(user.displayName)}</a>
          <button className="link logout" onClick={() => (pending || !sync.online ? setLeaving(true) : logout())}>خروج</button>
        </header>
      </div>
      <nav className="nav" aria-label="الأقسام">
          {navFor(user).map(([path, label, icon]) => (
            <a key={path} href={href(path)} aria-current={section === path ? "page" : undefined}>
              <NavIcon name={icon} />
              <span>{label}</span>
            </a>
          ))}
      </nav>
      <main className="content">
        {!sync.data
          ? sync.online ? <p className="sub">جارٍ تحميل بياناتك لأول مرة…</p>
            : <Notice tone="warn">لم تُحمَّل بياناتك بعد، ولا يوجد اتصال. <button className="btn btn-primary btn-sm" onClick={renewNow}>أعد المحاولة</button></Notice>
          : <Guard key={IN_PLACE.has(route[0] ?? "") ? route.slice(0, route[0] === "students" ? 2 : 1).join("/") : route.join("/")}>
            <Page route={route} user={user} passwordChangeEnabled={passwordChangeEnabled} onPasswordChanged={passwordChanged} />
          </Guard>}
        {!route[0] && <Version />}
      </main>
      <Sheet open={leaving} title="هل تريد الخروج الآن؟" onClose={() => setLeaving(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setLeaving(false)}>البقاء</button>
          <button className="btn btn-primary" onClick={logout}>خروج على أي حال</button></>}>
        {pending > 0 && <p>في الجهاز سجلات لم تُرسل بعد (<span className="num">{pending}</span>). تبقى محفوظة، وتُرسل حين تدخل بحسابك من جديد.</p>}
        {!sync.online && <p><b>لا يوجد اتصال الآن.</b> إن خرجت فلن تستطيع الدخول حتى يعود الاتصال.</p>}
      </Sheet>
    </div>
  );
}

/** رقم النسخة: يقرؤه المستخدم بالهاتف لمن يساعده، فيُعرف هل وصله التحديث. */
const Version = () => <p className="version">النسخة <bdi className="num">{__APP_VERSION__}</bdi></p>;

/** نسخة جديدة لم يأتِ وقت مناسب لتطبيقها (lib/update.ts): يقرر المستخدم. */
function UpdateBar({ entering }: { entering: boolean }) {
  if (!useUpdateWaiting()) return null;
  return (
    <div className="update-bar" role="status">
      <span>يوجد تحديث للتطبيق.{entering && " ما أدخلته محفوظ."}</span>
      <button className="btn btn-primary btn-sm" onClick={() => location.reload()}>حدّث الآن</button>
    </div>
  );
}

/** صفحات تتغير خياراتها في مكانها: لا يُعاد بناؤها مع كل اختيار، فيبقى التركيز حيث هو. */
const IN_PLACE = new Set(["stats", "students", "uploads", "make"]);

/** خطأ في صفحة لا يترك المستخدم أمام شاشة بيضاء: عمله محفوظ، والتنقل باقٍ. */
export class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Notice tone="error">
        تعذّر عرض هذه الصفحة. ما أدخلته محفوظ على جهازك.
        <button className="btn btn-primary btn-sm" onClick={() => location.reload()}>أعد فتحها</button>
        <a href={href("")}>العودة إلى البداية</a>
      </Notice>
    );
  }
}
