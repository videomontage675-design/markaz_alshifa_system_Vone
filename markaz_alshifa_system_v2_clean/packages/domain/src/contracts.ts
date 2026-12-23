// عقود الخادم والواجهة: الشكل الواحد للبيانات بين الطرفين (ADR-0013: حزمة مشتركة).
import type { IsoDate } from "./calendar";
import type { Direction, Range } from "./memorization";
import type { MonthlyReport, MonthlyStatus } from "./monthly";
import type { StudentStatus } from "./attendance";
import type { StoredRecord } from "./week-flow";
import type { WeeklyEntry } from "./weekly";
import type { DataScope, Permission, PermissionOverride, Role, Workspace } from "./access";
import type { AnnouncementKind } from "./announcements";
import type { TimeSettings } from "./period";

export interface BranchDTO {
  id: number; name: string; status: "active" | "suspended";
  /** R27: سبت بداية الفرع في النظام، تحدده المديرة. null: لم يبدأ */
  liveFrom: IsoDate | null;
  /** R27: متى أعلنت المديرة أن تقرير النظام هو الرسمي للفرع. null: المقارنة جارية أو لم يبدأ */
  officialAt: string | null;
}
export interface TeacherDTO { id: number; fullName: string; phone: string | null; branchId: number; isActive: boolean }
export interface CircleDTO {
  id: number; branchId: number; teacherId: number; name: string;
  gender: "male" | "female"; meetingDays: number; status: "active" | "inactive";
}
export interface StudentDTO {
  id: number; fullName: string; gender: "male" | "female"; birthYear: number | null;
  circleId: number; guardianPhone: string | null; enrolledOn: IsoDate; status: StudentStatus;
  direction: Direction; notebookOrder: number;
  /** موضع الحفظ من الكشف الأول، للطالب الذي لا أسبوع له بعد */
  baseline: Range | null;
}

/** رفع أسبوع حلقة (ج-5: الرفع = اعتماد المشرف). */
export interface SubmissionDTO {
  circleId: number;
  weekStart: IsoDate;
  meetingDays: number;
  submittedAt: string;
  submittedBy: string;
  revision: number;
  /** R16: يُقفل الكشف لحظة رفعه، ولا يُفتح إلا بموافقة المديرة */
  locked: boolean;
  /** آخر طلب تعديل لهذه النسخة من الكشف (R20) */
  editRequest: EditRequestDTO | null;
  /** نسبة حضور الحلقة في الأسبوع (ق-07) */
  attendanceRate: number | null;
}

/** موضع الخطأ في طلب التعديل */
export type EditField = "hifz" | "review" | "attendance" | "grade";

export interface EditRequestDTO {
  id: number;
  status: "pending" | "allowed" | "denied";
  fields: EditField[];
}

/** طلب ينتظر قرار المديرة */
export interface EditRequestItem {
  id: number;
  circleId: number;
  circleName: string;
  branchName: string;
  weekStart: IsoDate;
  fields: EditField[];
  requestedBy: string;
  requestedAt: string;
}

export interface Bootstrap {
  syncedAt: string;
  branches: BranchDTO[];
  teachers: TeacherDTO[];
  circles: CircleDTO[];
  students: StudentDTO[];
  studentPaths: StudentPathDTO[];
  grades: { code: string; label: string }[];
  dailyRecitationTypes: DailyRecitationTypeDTO[];
  /** آخر موضع سمّعه كل طالب من كل نوع: لاقتراح البداية التالية دون اتصال. قد يغيب عن بيانات محفوظة قبله */
  lastRecitations?: { studentId: number; typeCode: string; range: Range }[];
  settings: {
    dropout_weeks: number;
    upload_deadline: { weekday: number; time: string };
    default_direction: Direction;
    password_change_enabled: boolean;
    /** جوال مسؤول النظام بصيغة دولية دون «+»، لزر «راسل مسؤول النظام» في شاشة الدخول. null: لم يُضبط */
    admin_phone: string | null;
  } & TimeSettings;
  /** رفع الأسابيع في النطاق، لآخر 12 أسبوعاً */
  submissions: SubmissionDTO[];
  /** للمشرف: آخر 4 أسابيع مرفوعة لكل طالب (للتوقع وملخص الاستثناءات دون اتصال)، وكل كشف مفتوح للتعديل وما قبله، وما قبل كل أسبوع لم يُرفع */
  records: StoredRecord[];
  unreadNotifications: number;
}

export interface DailyRecitationTypeDTO {
  code: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
}

export interface StudentPathDTO {
  studentId: number;
  pathCode: string;
  label: string;
  kind: string;
  start: Range | null;
  changedAt: string;
}

export type DailyAttendanceStatus = "present" | "absent" | "late" | "excused";

export interface DailyAttendanceDTO {
  studentId: number;
  status: DailyAttendanceStatus;
  note: string | null;
  recordedAt: string;
}

export interface DailyRecitationDTO {
  id: string;
  studentId: number;
  typeCode: string;
  range: Range;
  grade: string | null;
  note: string | null;
  recordedAt: string;
}

/** أمر رفع الأسبوع (ADR-0003): الأسبوع كاملاً، بمفتاح عدم تكرار. */
export interface WeekCommand {
  idempotencyKey: string;
  circleId: number;
  weekStart: IsoDate;
  meetingDays: number;
  /** نسخة قائمة الطلاب التي أُعدّ عليها الأسبوع */
  records: (WeeklyEntry & { studentId: number })[];
}

export interface WeekResult {
  submission: SubmissionDTO;
  records: StoredRecord[];
  /** true إن كان الأمر نفسه وصل من قبل (لم يُكرَّر) */
  duplicate: boolean;
}

/** ملخص طالب في «هل هذا صحيح؟» قبل الرفع (ق-13). */
export interface WeekSummaryRow {
  id: number;
  name: string;
  direction: Direction;
  entry: WeeklyEntry;
  /** موضعه قبل هذا الأسبوع: آخر أسبوع، أو الكشف الأول */
  before: Range | null;
  fullyAbsent: boolean;
  /** لم يتقدم حفظه منذ 3 أسابيع */
  stalled: boolean;
}

/** ملف Excel سليم لم يُحفظ بعد: يُعرض على المشرف، ولا يُرفع ويُقفل إلا بتأكيده. */
export interface WeekPreview {
  /** الملف كما نُزّل، لم تتغير فيه خانة */
  unchanged: boolean;
  rows: WeekSummaryRow[];
}

/** خطأ تحقق في الأسبوع: لكل طالب رسائله، أو للأسبوع كاملاً. */
export interface WeekErrorDetail {
  studentId?: number;
  row?: number;
  message: string;
}

export type NotificationKind = "week_submitted" | "dropout" | "monthly_submitted" | "monthly_approved" | "monthly_returned"
  | "edit_requested" | "edit_allowed" | "edit_denied" | "upload_reminder" | "branch_launch" | "branch_official" | "announcement";

export interface NotificationDTO {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  /** مسار داخل التطبيق، مثل #/month/12/2026-11 */
  link: string | null;
  /** نوع الإشعار اليدوي (تعميم، إنذار…)، أو null للإشعار التلقائي */
  announcementKind: AnnouncementKind | null;
  createdAt: string;
  readAt: string | null;
}

export interface DashboardBranch {
  id: number;
  name: string;
  /** R18: منتظم + منقطع */
  students: number;
  circles: number;
  /** نسبة الحضور لآخر أسبوع، أو null إن لم ترفع أي حلقة (R9) */
  attendanceRate: number | null;
  /** المنبَّه عنهم: الطلاب المنقطعون */
  flagged: number;
  /** آخر تذكير لمشرف الفرع بكشوف هذا الأسبوع */
  remindedAt: string | null;
  notUploaded: { circleId: number; name: string }[];
}

export interface DashboardDTO {
  weekStart: IsoDate;
  generatedAt: string;
  branches: DashboardBranch[];
}

export interface MonthlyStudentRow {
  studentId: number;
  fullName: string;
  hifz: Range | null;
  review: Range | null;
  absenceTotal: number;
  excuseTotal: number;
  lastGrade: string | null;
  weeksRecorded: number;
}

export interface MonthlyDTO {
  circleId: number;
  circleName: string;
  branchName: string;
  teacherName: string;
  month: string;
  status: MonthlyStatus;
  /** هل يمكن اعتماده الآن (انتهى الشهر) */
  monthOver: boolean;
  managerApproved: { by: string; at: string } | null;
  returned: { by: string; at: string; note: string } | null;
  /** المعتمد يُعرض من اللقطة المجمّدة، وغيره يُحسب الآن (ADR-0010) */
  frozen: boolean;
  report: Omit<MonthlyReport, "rows"> & { rows: MonthlyStudentRow[] };
}

export interface MonthlyListItem {
  circleId: number;
  circleName: string;
  branchId: number;
  branchName: string;
  month: string;
  status: MonthlyStatus;
  missingWeeks: number;
  /** R27: أسابيع الشهر المطلوبة من الحلقة: من بداية فرعها، لا الشهر كله */
  weeks: number;
  /** في الشهر كشف طُلب تعديله ولم ينتهِ */
  editOpen: boolean;
  /** حضور الحلقة في الشهر، وفي الذي قبله */
  attendanceRate: number | null;
  previousRate: number | null;
}

/** نتيجة اعتماد دفعة من التقارير السليمة: ما تغيّر منها منذ عُرض يُترك لتنظر فيه المديرة. */
export interface BulkApproval {
  approved: number[];
  skipped: { circleId: number; message: string }[];
}

/** سجل الطالب كاملاً (ق-10): بياناته، وكل أسابيعه، ونقله بين الحلقات. */
export interface StudentHistoryDTO {
  student: {
    id: number; fullName: string; gender: "male" | "female"; birthYear: number | null; guardianPhone: string | null;
    enrolledOn: IsoDate; status: StudentStatus; statusSince: IsoDate | null; direction: Direction;
    circleId: number; circleName: string; branchName: string; teacherName: string;
  };
  /** الأحدث أولاً */
  weeks: (StoredRecord & { meetingDays: number; circleName: string; advanced: boolean | null })[];
  transfers: { on: IsoDate; from: string; to: string }[];
}

export interface SupportersReportDTO {
  from: string;
  to: string;
  branches: string[];
  generatedAt: string;
  totals: SupportersFigures;
  perBranch: (SupportersFigures & { branch: string })[];
}

/** أرقام مجمّعة فقط (أ-9، ASR-07): لا اسم ولا رقم طالب. */
export interface SupportersFigures {
  students: number;
  circles: number;
  attendanceRate: number | null;
  /** متوسط الأجزاء المكتملة للطالب آخر الفترة (س-3: [افتراض] الأجزاء المكتملة) */
  avgCompletedJuz: number | null;
  /** مجموع الأجزاء التي أُكملت خلال الفترة */
  juzGained: number;
  /** من ختموا خلال الفترة */
  khatim: number;
}

/** المستخدم بعد الدخول (GET /me): كل ما تحتاجه الواجهة لتقرر ما تُظهر. والخادم يعيد الفحص دائماً. */
export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  roleLabel: string;
  /** هيكل الواجهة الذي يراه (الأقسام والرئيسية) */
  workspace: Workspace;
  /** الإذن الفعلي: أذونات الدور مع الممنوح وناقص المسحوب */
  permissions: Permission[];
  /** null = كل الفروع */
  branchIds: number[] | null;
  /** null = كل الحلقات؛ للأدوار المقيدة بحلقات محددة */
  circleIds?: number[] | null;
  mustChangePassword?: boolean;
  /** يضبطه مسؤول النظام؛ undefined للحسابات المحفوظة من نسخة أقدم */
  passwordChangeEnabled?: boolean;
}

export interface UserDTO {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  roleLabel: string;
  workspace: Workspace;
  scope: DataScope;
  isActive: boolean;
  branchIds: number[];
  circleIds?: number[];
  /** ما مُنح لهذا المستخدم أو سُحب منه زيادة على دوره */
  overrides: PermissionOverride[];
}

export interface RosterRowPreview {
  row: number;
  fullName: string;
  birthYear: number | null;
  guardianPhone: string | null;
  enrolledOn: IsoDate | null;
  direction: Direction | null;
  hifzText: string;
  hifz: Range | null;
  /** مشكلات تمنع الحفظ حتى تُحل */
  errors: string[];
  /** تكرار يحتاج تأكيداً (R2) */
  duplicateOf: number | null;
}

// ─── المراقبة (monitoring، HLD/07 §13): لمن يملك ops.view ───────────
export type OpsKind = "error" | "rejected";
export interface OpsSummary {
  /** آخر 24 ساعة */
  errors: number;
  rejected: number;
  failedLogins: number;
  pushFailed: number;
  /** أسماء مقفلة الآن بحد محاولات الدخول */
  lockedUsernames: string[];
  lastErrorAt: string | null;
}
export interface OpsEventDTO {
  id: number; at: string; kind: OpsKind; userName: string | null;
  method: string; path: string; status: number; code: string; message: string | null;
  /** المسموح وحده: circleId، weekStart، date، reason، issues */
  context: { circleId?: number; weekStart?: string; date?: string; reason?: string; issues?: number } | null;
}
export interface AuditDTO {
  id: number; at: string; userName: string | null; action: string; entity: string; entityId: string | null;
  details: unknown;
}
