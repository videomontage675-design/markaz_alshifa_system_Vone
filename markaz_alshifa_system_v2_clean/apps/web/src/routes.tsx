// جدول المسارات: أي صفحة تُعرض لكل رابط ولمن، والقسم الذي تنتمي إليه في التنقل.
import { can, type Permission, type Workspace } from "@alshifa/domain";
import type { User } from "./lib/api";
import { href } from "./lib/router";
import { Home, Overview } from "./pages/Home";
import { EditRequests } from "./pages/ManagerHome";
import { WeekEntry } from "./pages/WeekEntry";
import { CirclePage } from "./pages/CirclePage";
import { WeekReport } from "./pages/WeekReport";
import { MonthlyReport } from "./pages/Monthly";
import { MonthlyList } from "./pages/SupervisorMonthly";
import { Sheets } from "./pages/SupervisorSheets";
import { Supporters } from "./pages/Supporters";
import { Notifications } from "./pages/Notifications";
import { Circles, SupervisorPeriod } from "./pages/Supervisor";
import { PastWeeks } from "./pages/SupervisorWeeks";
import { PickExcel } from "./pages/SupervisorExcel";
import { BranchList } from "./pages/admin/BranchList";
import { BranchPage as AdminBranch } from "./pages/admin/BranchPage";
import { People } from "./pages/admin/People";
import { Roster, RosterList } from "./pages/admin/Roster";
import { SettingsHome, SettingsSection } from "./pages/admin/Settings";
import { Roles } from "./pages/admin/Roles";
import { Health } from "./pages/admin/Health";
import { BranchPage, DropoutsPage } from "./pages/Branch";
import { LaunchPage } from "./pages/Launch";
import { MakeReport, ReportsHub } from "./pages/ManagerReports";
import { ManagerMonthly, Uploads } from "./pages/ManagerFollow";
import { Stats } from "./pages/Stats";
import { StudentPage, StudentsHome, StudentsList } from "./pages/Students";
import { MyStudents } from "./pages/MyStudents";
import { Account } from "./pages/Account";
import { ChangePassword } from "./pages/ChangePassword";
import { TeacherDay } from "./pages/Teacher";
import { Notice } from "./components/ui";
import type { IconName } from "./components/Icon";

// هندسة المعلومات (docs/03-design/ux/ux-research-and-ia.md §4): ثلاثة أقسام أو أربعة لكل دور، باسم المهمة لا باسم البيانات،
// ومستويان فقط: القسم، ثم صفحة داخله. والإشعارات جرس في الشريط العلوي.
// الأقسام لكل مساحة عمل (لا لكل دور): الدور الجديد يختار مساحته من جدول roles فيرث أقسامها.
// والقسم الذي يحتاج إذناً يختفي عمن لا يملكه (سحب إذن «الإحصاء» من مستخدم يخفي القسم دون تعديل هنا).
type NavItem = [path: string, label: string, icon: IconName, needs?: Permission];
export const NAV: Record<Workspace, NavItem[]> = {
  supervisor: [["", "الرئيسية", "home"], ["day", "اليوم", "calendar"], ["circles", "حلقاتي", "book"], ["students", "الطلاب", "person"], ["sheets", "التقارير", "report"]],
  manager: [["", "الرئيسية", "home"], ["stats", "الإحصاء", "chart", "insights.view"], ["students", "الطلاب", "person"], ["reports", "التقارير", "report"]],
  admin: [["", "الرئيسية", "home"], ["branches", "الفروع", "building"], ["people", "الأشخاص", "person"], ["settings", "الإعدادات", "gear"]],
};
// المعلم عمله يومي: لا كشوف أسبوعية ولا تقارير
const TEACHER_NAV: NavItem[] = [["", "الرئيسية", "home"], ["day", "اليوم", "calendar"], ["students", "طلابي", "person"]];
const WEEKLY = new Set(["week", "at", "circles", "weeks", "sheets", "period", "pick", "report", "monthly", "month"]);
export const navFor = (user: User) => (user.role === "teacher" ? TEACHER_NAV : NAV[user.workspace]).filter(([path, , , needs]) =>
  (path !== "day" || (user.workspace === "supervisor" && user.circleIds != null && can(user, "week.submit"))) &&
  (!needs || can(user, needs)));

/** زر «إجراء سريع» وسط شريط المديرة: أكثر ما تفعله في أسبوعها، بلمستين من أي صفحة. */
const MANAGER_ACTIONS: NavItem[] = [
  ["uploads", "ذكّري المشرفين", "send"], ["monthly", "اعتمدي السليمة", "check"],
  ["notifications/new", "إشعار جديد", "bell", "announcements.send"], ["reports", "تقرير جديد", "report"],
];
/** والمشرف: «أكمل الإدخال» فوقها (من بيانات الأسبوع، في النافذة نفسها)، ثم هذه. */
const SUPERVISOR_ACTIONS: NavItem[] = [
  ["students/new", "طالب جديد", "plus", "students.manage"], ["pick/excel", "ملف Excel", "table", "week.submit"],
  ["sheets", "شارك كشف الأسبوع", "send"], ["notifications/new", "إشعار جديد", "bell", "announcements.send"],
];
export const quickActionsFor = (user: User) => {
  if (user.role === "teacher") return [];
  const list = user.workspace === "manager" ? MANAGER_ACTIONS : user.workspace === "supervisor" ? SUPERVISOR_ACTIONS : [];
  return list.filter(([, , , needs]) => !needs || can(user, needs));
};

/** القسم الذي تنتمي إليه كل صفحة، ليبقى موضع المستخدم ظاهراً في التنقل. هذا لمسؤول النظام، وبعده المديرة والمشرف. */
const SECTION: Record<string, string> = {
  branches: "branches", roster: "branches", circle: "branches", student: "branches",
  people: "people", settings: "settings", roles: "settings", notifications: "notifications",
};

const MANAGER_SECTION: Record<string, string> = {
  stats: "stats", branch: "reports", circle: "students", students: "students", student: "students", dropouts: "students",
  reports: "reports", uploads: "reports", launch: "reports", monthly: "reports", month: "reports", report: "reports", make: "reports", supporters: "reports",
  notifications: "notifications",
};

/** عند المشرف: كشف الأسبوع والتقرير الشهري كلاهما في «التقارير»، والإدخال في «حلقاتي»، وبقية الأقسام تُفتح من الرئيسية. */
const SUPERVISOR_SECTION: Record<string, string> = {
  day: "day", circles: "circles", week: "circles", at: "circles", students: "students", student: "students", circle: "students",
  sheets: "sheets", period: "sheets", report: "sheets", monthly: "sheets", month: "sheets",
  notifications: "notifications",
};

export const sectionOf = (workspace: Workspace, page = "") =>
  // «حسابي» خارج الأقسام: لا يُضاء له قسم (ولا «الرئيسية»)
  page === "account" ? "account" : workspace === "manager" ? MANAGER_SECTION[page] ?? "" : workspace === "supervisor" ? SUPERVISOR_SECTION[page] ?? "" : SECTION[page] ?? "";

export function Page({ route, user, passwordChangeEnabled, onPasswordChanged, onLogout }: {
  route: string[];
  user: User;
  passwordChangeEnabled: boolean;
  onPasswordChanged: () => void | Promise<void>;
  onLogout: () => void;
}) {
  const [a, b, c, d, e] = route;
  const n = (x?: string) => Number(x);
  const sup = user.workspace === "supervisor";
  const may = (p: Permission) => can(user, p);
  if (user.role === "teacher" && WEEKLY.has(a ?? "")) return <NotFound />;
  if (user.workspace === "manager") {
    switch (a) {
      case "stats": return may("insights.view") ? <Stats route={route} /> : <NotFound />;
      case "students": return b ? <StudentsList key={b} route={route} /> : <StudentsHome />;
      case "requests": return may("week.edit.decide") ? <EditRequests /> : <NotFound />;
      case "launch": return may("branch.launch") ? <LaunchPage /> : <NotFound />;
      case "reports": return <ReportsHub />;
      case "uploads": return <Uploads week={b} />;
      case "monthly": return <ManagerMonthly key={b} month={b} />;
      case "make": return b === "center" || b === "branch" || b === "circle" ? <MakeReport route={route} /> : <NotFound />;
    }
  }
  if (user.workspace === "admin") {
    switch (a) {
      case "branches": return b === undefined || b === "new" ? <BranchList adding={b === "new"} /> : <AdminBranch key={b} branchId={n(b)} tab={c} />;
      case "roster": return b ? <Roster key={b} circleId={n(b)} /> : <RosterList />;
      case "people": return <People key={b ?? ""} arg={b} me={user} />;
      case "settings": return b ? <SettingsSection key={b} section={b} /> : <SettingsHome user={user} />;
      case "roles": return may("access.manage") ? <Roles key={b ?? ""} arg={b} /> : <NotFound />;
      case "health": return may("ops.view") ? <Health /> : <NotFound />;
    }
  }
  switch (a) {
    case undefined: return <Home user={user} />;
    case "day": return sup && user.circleIds != null && may("week.submit") ? <TeacherDay key={`${b ?? ""}/${c ?? ""}`} circleId={b ? n(b) : undefined} date={c} /> : <NotFound />;
    case "week": return may("week.submit") && b && c ? <WeekEntry key={`${b}/${c}`} circleId={n(b)} week={c} reviewing={d === "review"} focus={d === "s" && e ? n(e) : undefined} /> : <NotFound />;
    case "at": return sup && b ? <Circles key={b} week={b} /> : <NotFound />;
    case "circles": return sup ? <Circles /> : <NotFound />;
    case "weeks": return sup ? <PastWeeks /> : <NotFound />;
    case "sheets": return sup ? <Sheets week={b} /> : <NotFound />;
    case "period": return sup ? <SupervisorPeriod key={b} branch={b} /> : <NotFound />;
    case "students": return sup ? <MyStudents adding={b === "new"} /> : <NotFound />;
    case "pick": return sup && b === "excel" ? <PickExcel /> : <NotFound />;
    case "report": return b === "week" && c && d ? <WeekReport key={`${c}/${d}`} circleId={n(c)} week={d} supervisor={sup} /> : <NotFound />;
    case "circle": return b ? <CirclePage circleId={n(b)} canEdit={may("students.manage")} /> : <NotFound />;
    case "monthly": return <MonthlyList key={b} month={b} user={user} />;
    case "month": return b && c ? <MonthlyReport user={user} circleId={n(b)} month={c} /> : <NotFound />;
    case "branch": return b && !sup ? <BranchPage key={b} branchId={n(b)} excel={may("reports.export")} /> : <NotFound />;
    case "student": return b ? <StudentPage key={b} id={n(b)} workspace={user.workspace} excel={may("reports.export")} /> : <NotFound />;
    case "dropouts": return <DropoutsPage canOpenBranch={!sup} excel={may("reports.export")} />;
    case "supporters": return may("reports.supporters") ? <Supporters /> : <NotFound />;
    case "overview": return user.workspace === "admin" ? <Overview /> : <NotFound />;
    case "notifications": return <Notifications key={route.slice(0, 3).join("/")} route={route} user={user} />;
    case "account": return <Account user={user} onLogout={onLogout} />;
    case "change-password": return passwordChangeEnabled
      ? <ChangePassword onChanged={onPasswordChanged} />
      : <NotFound />;
    default: return <NotFound />;
  }
}

const NotFound = () => <Notice>هذه الصفحة غير موجودة أو ليست من صلاحيتك. <a href={href("")}>العودة إلى البداية</a></Notice>;
