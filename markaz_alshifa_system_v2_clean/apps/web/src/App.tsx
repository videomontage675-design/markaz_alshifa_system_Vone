// هيكل التطبيق: الجلسة، والمزامنة، وشريط التحديث، والتنقل. أما أي صفحة تُعرض لأي رابط فمن routes.tsx.
import { Component, useEffect, useState, type ReactNode } from "react";
import { api, setToken, type User } from "./lib/api";
import { clearSession, loadSession, requestPersistence, saveSession, type Session } from "./lib/store";
import { expireInsights, resetInsights } from "./lib/useInsights";
import { reconnect, refresh, renewNow, start, stop, useSync, wentOffline } from "./lib/sync";
import { checkForUpdate, typingDone, useUpdateWaiting } from "./lib/update";
import { useRoute, href } from "./lib/router";
import { shortStamp } from "./lib/format";
import { Login } from "./pages/Login";
import { Notice, Sheet } from "./components/ui";
import { NavIcon } from "./components/Icon";
import { navFor, Page, quickActionsFor, sectionOf } from "./routes";
import { initialOf } from "./pages/Account";
import { ChangePassword } from "./pages/ChangePassword";
import { NextEntry } from "./pages/Supervisor";

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const sync = useSync();
  const route = useRoute();
  const [leaving, setLeaving] = useState(false);
  const [quick, setQuick] = useState(false);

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
    void refresh(); // الخادم رفض بيانات الأجهزة قبل التغيير (PASSWORD_CHANGE_REQUIRED)
    location.hash = href("account");
  };
  // الكلمة المؤقتة تُغيَّر دائماً، أياً كان إعداد التغيير الذاتي
  if (user.mustChangePassword) {
    return <ChangePassword required onChanged={passwordChanged} />;
  }
  const pending = sync.outbox.filter((i) => !i.failed).length + sync.dailyOutbox.filter((i) => !i.failed).length;
  const status = sync.renewing ? { state: "busy", text: "جارٍ التحديث…" } : !sync.online
    ? { state: "offline", text: pending ? `دون اتصال (${pending})` : "دون اتصال" }
    : sync.flushing || sync.dailyFlushing ? { state: "busy", text: "جارٍ الإرسال…" }
      : pending ? { state: "offline", text: `بانتظار الإرسال (${pending})` }
        : { state: "online", text: sync.data ? shortStamp(sync.data.syncedAt) : "جارٍ التحديث…" };
  const section = user.role === "teacher" && ["students", "student", "circle"].includes(route[0] ?? "")
    ? "students" : sectionOf(user.workspace, route[0]);
  const unread = sync.data?.unreadNotifications ?? 0;

  // الشريط: اسم المستخدم، وتحته حلقته (المعلم) أو فروعه (المشرف) أو دوره
  const teacher = user.role === "teacher";
  const under = teacher ? sync.data?.circles.filter((c) => c.status === "active").map((c) => c.name).join("، ")
    : user.workspace === "supervisor" ? sync.data?.branches.map((b) => b.name).join(" · ")
      : user.roleLabel !== user.displayName ? user.roleLabel : "";

  // الأقسام، وزر «إجراء سريع» في وسطها لمن له إجراءات
  const actions = quickActionsFor(user);
  const navItems = navFor(user).map(([path, label, icon]) => (
    <a key={path} href={href(path)} aria-current={section === path ? "page" : undefined}>
      <NavIcon name={icon} />
      <span>{label}</span>
    </a>
  ));
  if (actions.length) navItems.splice(Math.ceil(navItems.length / 2), 0, (
    <button key="quick" type="button" className="nav-fab" aria-haspopup="dialog" aria-expanded={quick} onClick={() => setQuick(true)}>
      <span className="fab-ring"><NavIcon name="plus" /></span>
      <span className="fab-label">إجراء سريع</span>
    </button>
  ));

  return (
    <div className="shell" data-task={route[0] === "week" ? "week" : teacher && route[0] === "day" ? "entry" : undefined}>
      <div className="top">
        <UpdateBar entering={route[0] === "week"} />
        <header className="statusbar">
          <a className="who" href={href("")}>
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="" width={40} height={40} />
            {/* المشرف اسمه «مشرف فروع كذا» فيطول: دوره سطراً صغيراً، وفروعه تحته بخط واضح */}
            {user.workspace === "supervisor" && !teacher && under ? (
              <span className="brand-user" data-flip>
                <small>{user.roleLabel}</small>
                <strong>{under}</strong>
              </span>
            ) : (
              <span className="brand-user">
                <strong>{user.displayName}</strong>
                <small>{under}</small>
              </span>
            )}
          </a>
          {/* الحال ظاهرة نصاً على كل شاشة، والضغط عليها يحدّث البيانات */}
          <button className="sync" data-state={status.state} title="اضغط لتحديث البيانات" onClick={() => { expireInsights(); renewNow(); checkForUpdate(); }}>
            <span role="status">
              {!sync.online ? <NavIcon name="wifi-off" /> : status.state === "busy" ? <NavIcon name="refresh" /> : <i className="dot" aria-hidden />}
              {status.state === "online" && sync.data && <span className="sync-word">محدّث </span>}{status.text}
            </span>
          </button>
          <a className="bell" href={href("notifications")} aria-current={section === "notifications" ? "page" : undefined}
            aria-label={`الإشعارات${unread ? `، ${unread} جديدة` : ""}`}>
            <NavIcon name="bell" />{unread > 0 && <span className="count num" aria-hidden>{unread > 99 ? "99+" : unread}</span>}
          </a>
          <a className="me" href={href("account")} aria-current={route[0] === "account" ? "page" : undefined}
            aria-label={`حسابي: ${user.displayName}`}>{initialOf(user.displayName)}</a>
        </header>
      </div>
      <nav className="nav" aria-label="الأقسام">
        {navItems}
      </nav>
      <main className="content">
        {!sync.data
          ? sync.online ? <p className="sub">جارٍ تحميل بياناتك لأول مرة…</p>
            : <Notice tone="warn">لم تُحمَّل بياناتك بعد، ولا يوجد اتصال. <button className="btn btn-primary btn-sm" onClick={renewNow}>أعد المحاولة</button></Notice>
          : <Guard key={IN_PLACE.has(route[0] ?? "") ? route.slice(0, route[0] === "students" ? 2 : 1).join("/") : route.join("/")}>
            <Page route={route} user={user} passwordChangeEnabled={passwordChangeEnabled} onPasswordChanged={passwordChanged}
              onLogout={() => (pending || !sync.online ? setLeaving(true) : void logout())} />
          </Guard>}
      </main>
      <Sheet open={leaving} title="هل تريد الخروج الآن؟" onClose={() => setLeaving(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setLeaving(false)}>البقاء</button>
          <button className="btn btn-primary" onClick={logout}>خروج على أي حال</button></>}>
        {pending > 0 && <p>في الجهاز سجلات لم تُرسل بعد (<span className="num">{pending}</span>). تبقى محفوظة، وتُرسل حين تدخل بحسابك من جديد.</p>}
        {!sync.online && <p><b>لا يوجد اتصال الآن.</b> إن خرجت فلن تستطيع الدخول حتى يعود الاتصال.</p>}
      </Sheet>
      {actions.length > 0 && (
        <Sheet open={quick} title="إجراء سريع" onClose={() => setQuick(false)}>
          {quick && user.workspace === "supervisor" && !teacher && <NextEntry onGo={() => setQuick(false)} />}
          <div className="quick-grid">
            {actions.map(([path, label, icon]) => (
              <a key={path} href={href(path)} onClick={() => setQuick(false)}>
                <span className="quick-icon"><NavIcon name={icon} /></span>{label}
              </a>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}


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
