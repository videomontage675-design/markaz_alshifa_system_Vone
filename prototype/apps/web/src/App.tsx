import { useEffect, useState } from "react";
import { api, setToken, type User } from "./lib/api";
import { clearSession, loadSession, requestPersistence, saveSession, type Session } from "./lib/store";
import { setOnline, start, stop, useSync } from "./lib/sync";
import { useRoute, href } from "./lib/router";
import { shortStamp } from "./lib/format";
import { Login } from "./pages/Login";
import { Home } from "./pages/Home";
import { WeekEntry } from "./pages/WeekEntry";
import { CirclePage } from "./pages/CirclePage";
import { MonthlyList, MonthlyReport, Supporters, WeekReport } from "./pages/Reports";
import { Notifications } from "./pages/Notifications";
import { Admin } from "./pages/Admin";
import { BranchPage, DropoutsPage } from "./pages/Branch";
import { Notice, Sheet } from "./components/ui";

type Icon = "home" | "chart" | "report" | "bell" | "gear";
// هندسة المعلومات (docs/ux-research-and-ia.md §4): ثلاثة أقسام أو أربعة لكل دور، باسم المهمة لا باسم البيانات،
// ومستويان فقط: القسم، ثم صفحة داخله. «الداعمون» تقرير، فمكانه داخل «التقارير».
const NAV: Record<User["role"], [string, string, Icon][]> = {
  supervisor: [["", "حلقاتي", "home"], ["monthly", "التقارير", "report"], ["notifications", "الإشعارات", "bell"]],
  manager: [["", "المتابعة", "chart"], ["monthly", "التقارير", "report"], ["notifications", "الإشعارات", "bell"]],
  admin: [["", "المتابعة", "chart"], ["admin", "الإعداد", "gear"], ["monthly", "التقارير", "report"], ["notifications", "الإشعارات", "bell"]],
};
/** القسم الذي تنتمي إليه كل صفحة، ليبقى موضع المستخدم ظاهراً في التنقل. */
const SECTION: Record<string, string> = {
  monthly: "monthly", month: "monthly", supporters: "monthly",
  week: "", circle: "", report: "", branch: "", dropouts: "",
  admin: "admin", notifications: "notifications",
};

// أيقونات خطية بسيطة: تُفهم من النظرة الأولى في شريط التنقل السفلي على الجوال.
const ICONS: Record<Icon, string> = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  chart: "M5 20V10m7 10V4m7 16v-7M3 20h18",
  report: "M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v5h5M9 13h6M9 17h6",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zm4 4h4",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3m0 14v3M4.9 4.9 7 7m10 10 2.1 2.1M2 12h3m14 0h3M4.9 19.1 7 17M17 7l2.1-2.1",
};
const NavIcon = ({ name }: { name: Icon }) => (
  <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden><path d={ICONS[name]} /></svg>
);

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const sync = useSync();
  const route = useRoute();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    void loadSession().then((s) => {
      setSession(s ?? null);
      if (s) void start(s);
    });
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  async function handleLogin(token: string, user: User) {
    const s = { token, user };
    await saveSession(s);
    void requestPersistence();
    setSession(s);
    await start(s);
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    await clearSession();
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
  const pending = sync.outbox.filter((i) => !i.failed && (!i.userId || i.userId === user.id)).length;
  const status = !sync.online
    ? { state: "offline", text: pending ? `دون اتصال · ${pending} بانتظار الإرسال` : "دون اتصال · عملك محفوظ على الجهاز" }
    : sync.flushing ? { state: "busy", text: "جارٍ الإرسال…" }
      : pending ? { state: "offline", text: `بانتظار الإرسال (${pending})` }
        : { state: "online", text: sync.data ? `محدّث ${shortStamp(sync.data.syncedAt)}` : "جارٍ التحديث…" };
  const section = SECTION[route[0] ?? ""] ?? "";

  return (
    <div className="shell" data-task={route[0] === "week" ? "entry" : undefined}>
      <div className="top">
        <div className="demo-ribbon">نسخة تجريبية · بيانات وهمية</div>
        <header className="statusbar">
          <a className="who" href={href("")}>
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="" width={40} height={40} />
            <span className="brand-user">
              <strong>متابعة الحلقات</strong>
              <small>{user.displayName}</small>
            </span>
          </a>
          <span className="sync" data-state={status.state} role="status"><span className="dot" aria-hidden />{status.text}</span>
          <button className="link logout" onClick={() => (pending ? setLeaving(true) : logout())}>خروج</button>
        </header>
      </div>
      <nav className="nav" aria-label="الأقسام">
          {NAV[user.role].map(([path, label, icon]) => (
            <a key={path} href={href(path)} aria-current={section === path ? "page" : undefined}>
              <NavIcon name={icon} />
              <span>{label}</span>
              {path === "notifications" && (sync.data?.unreadNotifications ?? 0) > 0 && <span className="count num">{sync.data!.unreadNotifications}</span>}
            </a>
          ))}
      </nav>
      <main className="content">
        {!sync.data ? <p className="sub">جارٍ تحميل بياناتك لأول مرة…</p> : <Page route={route} user={user} />}
      </main>
      <Sheet open={leaving} title="في الجهاز أسابيع لم تُرسل" onClose={() => setLeaving(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setLeaving(false)}>البقاء</button>
          <button className="btn btn-primary" onClick={logout}>خروج على أي حال</button></>}>
        <p>{pending} أسبوع بانتظار الإرسال. تبقى محفوظة على هذا الجهاز وتُرسل حين تعود وتدخل بحسابك، لكن الأفضل أن تنتظر الاتصال قبل الخروج.</p>
      </Sheet>
    </div>
  );
}

function Page({ route, user }: { route: string[]; user: User }) {
  const [a, b, c, d] = route;
  const n = (x?: string) => Number(x);
  switch (a) {
    case undefined: return <Home user={user} />;
    case "week": return user.role === "supervisor" && b && c ? <WeekEntry key={`${b}/${c}`} circleId={n(b)} week={c} /> : <NotFound />;
    case "report": return b === "week" && c && d ? <WeekReport circleId={n(c)} week={d} /> : <NotFound />;
    case "circle": return b ? <CirclePage circleId={n(b)} canEdit={user.role !== "manager"} /> : <NotFound />;
    case "monthly": return <MonthlyList key={b} month={b} user={user} />;
    case "month": return b && c ? <MonthlyReport user={user} circleId={n(b)} month={c} /> : <NotFound />;
    case "branch": return b && user.role !== "supervisor" ? <BranchPage key={b} branchId={n(b)} /> : <NotFound />;
    case "dropouts": return <DropoutsPage />;
    case "supporters": return user.role === "manager" ? <Supporters /> : <NotFound />;
    case "notifications": return <Notifications />;
    case "admin": return user.role === "admin" ? <Admin tab={b} /> : <NotFound />;
    default: return <NotFound />;
  }
}

const NotFound = () => <Notice>هذه الصفحة غير موجودة أو ليست من صلاحيتك. <a href={href("")}>العودة إلى البداية</a></Notice>;
