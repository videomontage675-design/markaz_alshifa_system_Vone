// جدول المسارات: أي صفحة تُعرض لكل رابط ولمن، والقسم الذي تنتمي إليه في التنقل.
import type { User } from "./lib/api";
import { href } from "./lib/router";
import { Home, Overview } from "./pages/Home";
import { EditRequests } from "./pages/ManagerHome";
import { WeekEntry } from "./pages/WeekEntry";
import { CirclePage } from "./pages/CirclePage";
import { WeekReport } from "./pages/WeekReport";
import { MonthlyList, MonthlyReport } from "./pages/Monthly";
import { Supporters } from "./pages/Supporters";
import { Notifications } from "./pages/Notifications";
import { Circles, PastWeeks, PickExcel, Sheets, SupervisorPeriod } from "./pages/Supervisor";
import { Admin } from "./pages/admin/Admin";
import { BranchPage, DropoutsPage } from "./pages/Branch";
import { LaunchPage } from "./pages/Launch";
import { ManagerMonthly, MakeReport, ReportsHub, Uploads } from "./pages/ManagerReports";
import { Stats } from "./pages/Stats";
import { StudentPage, StudentsHome, StudentsList } from "./pages/Students";
import { MyStudents } from "./pages/MyStudents";
import { Notice } from "./components/ui";
import type { IconName } from "./components/Icon";

// هندسة المعلومات (docs/ux-research-and-ia.md §4): ثلاثة أقسام أو أربعة لكل دور، باسم المهمة لا باسم البيانات،
// ومستويان فقط: القسم، ثم صفحة داخله. والإشعارات جرس في الشريط العلوي.
export const NAV: Record<User["role"], [string, string, IconName][]> = {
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

export const sectionOf = (role: User["role"], page = "") =>
  role === "manager" ? MANAGER_SECTION[page] ?? "" : role === "supervisor" ? SUPERVISOR_SECTION[page] ?? "" : SECTION[page] ?? "";

export function Page({ route, user }: { route: string[]; user: User }) {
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
