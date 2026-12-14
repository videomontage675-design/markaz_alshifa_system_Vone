import { Component, useEffect, useState, type ReactNode } from "react";
import { api, setToken, type User } from "./lib/api";
import { clearSession, loadSession, requestPersistence, saveSession, type Session } from "./lib/store";
import { expireInsights, resetInsights } from "./lib/useInsights";
import { reconnect, renewNow, start, stop, useSync, wentOffline } from "./lib/sync";
import { checkForUpdate, typingDone, useUpdateWaiting } from "./lib/update";
import { useRoute, href } from "./lib/router";
import { shortStamp } from "./lib/format";
import { Login } from "./pages/Login";
import { Home, Overview } from "./pages/Home";
import { EditRequests } from "./pages/ManagerHome";
import { WeekEntry } from "./pages/WeekEntry";
import { CirclePage } from "./pages/CirclePage";
import { MonthlyList, MonthlyReport, Supporters, WeekReport } from "./pages/Reports";
import { Notifications } from "./pages/Notifications";
import { Circles, PastWeeks, PickExcel, Sheets, SupervisorPeriod } from "./pages/Supervisor";
import { Admin } from "./pages/Admin";
import { BranchPage, DropoutsPage } from "./pages/Branch";
import { LaunchPage } from "./pages/Launch";
import { ManagerMonthly, MakeReport, ReportsHub, Uploads } from "./pages/ManagerReports";
import { Stats } from "./pages/Stats";
import { StudentPage, StudentsHome, StudentsList } from "./pages/Students";
import { MyStudents } from "./pages/MyStudents";
import { Notice, Sheet } from "./components/ui";
import { NavIcon, type IconName } from "./components/Icon";

// هندسة المعلومات (docs/ux-research-and-ia.md §4): ثلاثة أقسام أو أربعة لكل دور، باسم المهمة لا باسم البيانات،
// ومستويان فقط: القسم، ثم صفحة داخله. والإشعارات جرس في الشريط العلوي.
const NAV: Record<User["role"], [string, string, IconName][]> = {
  supervisor: [["", "الرئيسية", "home"], ["circles", "حلقاتي", "book"], ["sheets", "التقارير", "report"]],
  manager: [["", "الرئيسية", "home"], ["stats", "الإحصاء", "chart"], ["students", "الطلاب", "person"], ["reports", "التقارير", "report"]],
  admin: [["", "الرئيسية", "home"], ["admin", "الإعداد", "gear"], ["overview", "المتابعة", "chart"], ["monthly", "التقارير", "report"]],
};
/** القسم الذي تنتمي إليه كل صفحة، ليبقى موضع المستخدم ظاهراً في التنقل. هذا لمسؤول النظام، وبعده المديرة والمشرف. */
const SECTION: Record<string, string> = {
  monthly: "monthly", month: "monthly",
  overview: "overview", report: "overview", branch: "overview", dropouts: "overview", student: "overview",
  admin: "admin", circle: "admin", notifications: "notifications",
};
const MANAGER_SECTION: Record<string, string> = {
  stats: "stats", branch: "reports", circle: "students", students: "students", student: "students", dropouts: "students",
  reports: "reports", uploads: "reports", launch: "reports", monthly: "reports", month: "reports", report: "reports", make: "reports", supporters: "reports",
  notifications: "notifications",
};
/** عند المشرف: كشف الأسبوع والتقرير الشهري كلاهما في «التقارير»، والإدخال في «حلقاتي»، وبقية الأقسام تُفتح من الرئيسية. */
const SUPERVISOR_SECTION: Record<string, string> = {
  circles: "circles", week: "circles", at: "circles",
  sheets: "sheets", period: "sheets", report: "sheets", monthly: "sheets", month: "sheets",
  notifications: "notifications",
};
const sectionOf = (role: User["role"], page = "") =>
  role === "manager" ? MANAGER_SECTION[page] ?? "" : role === "supervisor" ? SUPERVISOR_SECTION[page] ?? "" : SECTION[page] ?? "";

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
  const pending = sync.outbox.filter((i) => !i.failed).length;
  const status = sync.renewing ? { state: "busy", text: "جارٍ التحديث…" } : !sync.online
    ? { state: "offline", text: pending ? `دون اتصال (${pending})` : "دون اتصال" }
    : sync.flushing ? { state: "busy", text: "جارٍ الإرسال…" }
      : pending ? { state: "offline", text: `بانتظار الإرسال (${pending})` }
        : { state: "online", text: sync.data ? `محدّث ${shortStamp(sync.data.syncedAt)}` : "جارٍ التحديث…" };
  const section = sectionOf(user.role, route[0]);
  const unread = sync.data?.unreadNotifications ?? 0;

  return (
    <div className="shell" data-task={route[0] === "week" ? "entry" : undefined}>
      <div className="top">
        <div className="demo-ribbon">نسخة تجريبية · بيانات وهمية</div>
        <UpdateBar entering={route[0] === "week"} />
        <header className="statusbar">
          <a className="who" href={href("")}>
            <img src={`${import.meta.env.BASE_URL}logo-96.webp`} alt="" width={40} height={40} />
            <span className="brand-user">
              <strong>متابعة الحلقات</strong>
              <small>{user.displayName}</small>
            </span>
          </a>
          <button className="sync" data-state={status.state} title="اضغط لتحديث البيانات" onClick={() => { expireInsights(); renewNow(); checkForUpdate(); }}>
            <NavIcon name="refresh" /><span role="status">{status.text}</span>
          </button>
          <a className="bell" href={href("notifications")} aria-current={section === "notifications" ? "page" : undefined}
            aria-label={`الإشعارات${unread ? `، ${unread} جديدة` : ""}`}>
            <NavIcon name="bell" />{unread > 0 && <span className="count num" aria-hidden>{unread > 99 ? "99+" : unread}</span>}
          </a>
          <button className="link logout" onClick={() => (pending || !sync.online ? setLeaving(true) : logout())}>خروج</button>
        </header>
      </div>
      <nav className="nav" aria-label="الأقسام">
          {NAV[user.role].map(([path, label, icon]) => (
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
          : <Guard key={IN_PLACE.has(route[0] ?? "") ? route.slice(0, route[0] === "students" ? 2 : 1).join("/") : route.join("/")}><Page route={route} user={user} /></Guard>}
        {!route[0] && <Version />}
      </main>
      <Sheet open={leaving} title="هل تريد الخروج الآن؟" onClose={() => setLeaving(false)}
        footer={<><button className="btn btn-quiet" onClick={() => setLeaving(false)}>البقاء</button>
          <button className="btn btn-primary" onClick={logout}>خروج على أي حال</button></>}>
        {pending > 0 && <p>في الجهاز كشوف لم تُرسل بعد (<span className="num">{pending}</span>). تبقى محفوظة، وتُرسل حين تدخل بحسابك من جديد.</p>}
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

function Page({ route, user }: { route: string[]; user: User }) {
  const [a, b, c, d] = route;
  const n = (x?: string) => Number(x);
  const sup = user.role === "supervisor";
  if (user.role === "manager") {
    switch (a) {
      case "stats": return <Stats route={route} />;
      case "students": return b ? <StudentsList key={b} route={route} /> : <StudentsHome />;
      case "requests": return <EditRequests />;
      case "launch": return <LaunchPage />;
      case "reports": return <ReportsHub />;
      case "uploads": return <Uploads week={b} />;
      case "monthly": return <ManagerMonthly key={b} month={b} />;
      case "make": return b === "center" || b === "branch" || b === "circle" ? <MakeReport route={route} /> : <NotFound />;
    }
  }
  switch (a) {
    case undefined: return <Home user={user} />;
    case "week": return sup && b && c ? <WeekEntry key={`${b}/${c}`} circleId={n(b)} week={c} reviewing={d === "review"} /> : <NotFound />;
    case "at": return sup && b ? <Circles key={b} week={b} /> : <NotFound />;
    case "circles": return sup ? <Circles /> : <NotFound />;
    case "weeks": return sup ? <PastWeeks /> : <NotFound />;
    case "sheets": return sup ? <Sheets week={b} /> : <NotFound />;
    case "period": return sup ? <SupervisorPeriod key={b} branch={b} /> : <NotFound />;
    case "students": return sup ? <MyStudents /> : <NotFound />;
    case "pick": return sup && b === "excel" ? <PickExcel /> : <NotFound />;
    case "report": return b === "week" && c && d ? <WeekReport key={`${c}/${d}`} circleId={n(c)} week={d} supervisor={sup} /> : <NotFound />;
    case "circle": return b ? <CirclePage circleId={n(b)} canEdit={user.role !== "manager"} /> : <NotFound />;
    case "monthly": return <MonthlyList key={b} month={b} user={user} />;
    case "month": return b && c ? <MonthlyReport user={user} circleId={n(b)} month={c} /> : <NotFound />;
    case "branch": return b && user.role !== "supervisor" ? <BranchPage key={b} branchId={n(b)} excel={user.role === "manager"} /> : <NotFound />;
    case "student": return b ? <StudentPage key={b} id={n(b)} role={user.role} /> : <NotFound />;
    case "dropouts": return <DropoutsPage canOpenBranch={!sup} excel={user.role !== "admin"} />;
    case "supporters": return user.role === "manager" ? <Supporters /> : <NotFound />;
    case "overview": return user.role === "admin" ? <Overview /> : <NotFound />;
    case "notifications": return <Notifications />;
    case "admin": return user.role === "admin" ? <Admin tab={b} arg={c} /> : <NotFound />;
    default: return <NotFound />;
  }
}

const NotFound = () => <Notice>هذه الصفحة غير موجودة أو ليست من صلاحيتك. <a href={href("")}>العودة إلى البداية</a></Notice>;
