// الصلاحيات الدقيقة (ADR-0006 + ADR-0017): كل قرار تفويض في الخادم والواجهة يسأل عن «إذن»، لا عن «دور».
//
//   - الإذن: ما يُسمح به (رفع أسبوع، اعتماد شهر...). قائمته هنا ثابتة في الشيفرة، لأن كل إذن يحرس شيفرة موجودة.
//   - الدور: حزمة أذونات افتراضية + نطاق بيانات (كل الفروع أو فروع مسندة) + مساحة عمل في الواجهة. الأدوار بيانات في القاعدة.
//   - الاستثناء: منح إذن لمستخدم بعينه أو سحبه منه، دون تغيير دوره. بيانات في القاعدة.
//
// الإذن الفعلي = (أذونات الدور ∪ الممنوح) − المسحوب. والدالة نفسها تعمل في الخادم (الحَكَم) وفي الواجهة (للإظهار فقط).

/**
 * قائمة الأذونات. كل واحد منها مأخوذ من فحص دور موجود في النسخة الأولى (المرجع بين القوسين)،
 * فلا يُضاف إذن لا تحرسه شيفرة.
 */
export const PERMISSIONS = {
  // الأسبوع (weekly)
  "week.submit": "رفع كشف الأسبوع وإدخاله دون اتصال", // weeks.ts:105، app.ts:140
  "week.edit.request": "طلب تعديل كشف مقفل", // edit-requests.ts:18
  "week.edit.decide": "السماح بتعديل كشف مقفل أو رفضه", // edit-requests.ts:56,66
  // الطلاب (students)
  "students.manage": "إضافة طالب وتعديله ونقله وترتيب الدفتر", // students.ts:76,103,130,155
  "students.directory": "دليل الحلقات لنقل الطلاب", // app.ts:182
  "students.roster": "رفع الكشوف الأولى للحلقات", // roster.ts:10، app.ts:275,280
  // الشهر (monthly)
  "monthly.decide": "اعتماد التقرير الشهري أو إعادته", // monthly.ts:117,147,182,220
  // الهيكل (organization)
  "branch.launch": "تحديد بداية الفرع في النظام وإعلان تقريره رسمياً", // launch.ts:25,70
  "admin.structure": "إدارة الفروع والمعلمين والحلقات", // admin.ts:28,49,74
  "admin.settings": "الإعدادات وسلّم التقدير", // admin.ts:176,231، app.ts:267
  // الهوية والصلاحيات (identity, access)
  "admin.users": "إدارة الحسابات", // admin.ts:109,121
  "access.manage": "منح الأذونات وسحبها، وإدارة الأدوار", // جديد: يحرس واجهة إدارة الأذونات نفسها
  // المتابعة والتقارير (insights)
  "followup.remind": "تذكير مشرف الفرع بكشوف لم تُرفع", // follow-up.ts:75
  "insights.view": "الإحصاء والمقارنات", // insights.ts:29
  "reports.export": "تصدير التقارير المعروضة إلى Excel", // app.ts:202
  "reports.supporters": "تقرير الداعمين", // supporters.ts:13
  // الإشعارات اليدوية (قرار صاحب المشروع، 17 ديسمبر 2026)
  "announcements.send": "إرسال إشعار يدوي: تعميم أو توجيه أو إنذار",
  "announcements.all": "رؤية كل الإشعارات اليدوية المرسلة في المركز ومن قرأها",
  // المراقبة (monitoring، HLD/07 §13)
  "ops.view": "مراقبة النظام: الأخطاء والطلبات المرفوضة وسجل التدقيق",
} as const;

export type Permission = keyof typeof PERMISSIONS;

/** الاسم القصير على الشاشة (كلمة أو كلمتان). والاسم الكامل أعلاه للتلميح والتقارير. */
export const PERMISSION_SHORT: Record<Permission, string> = {
  "week.submit": "رفع الكشف",
  "week.edit.request": "طلب تعديل",
  "week.edit.decide": "قرار التعديل",
  "students.manage": "إدارة الطلاب",
  "students.directory": "نقل الطلاب",
  "students.roster": "الكشوف الأولى",
  "monthly.decide": "اعتماد الشهر",
  "branch.launch": "بداية الفرع",
  "admin.structure": "الفروع والحلقات",
  "admin.settings": "الإعدادات",
  "admin.users": "الحسابات",
  "access.manage": "الصلاحيات",
  "followup.remind": "التذكير",
  "insights.view": "الإحصاء",
  "reports.export": "تصدير Excel",
  "reports.supporters": "تقرير الداعمين",
  "announcements.send": "إرسال إشعار",
  "announcements.all": "كل المرسَل",
  "ops.view": "المراقبة",
};
export const PERMISSION_LIST = Object.keys(PERMISSIONS) as Permission[];

/** الأذونات مجموعةً بمجال العمل، للعرض («حسابي»). كل إذن في مجموعة واحدة (يفحصه اختبار الحزمة). */
export const PERMISSION_GROUPS: readonly (readonly [string, readonly Permission[]])[] = [
  ["الأسبوع", ["week.submit", "week.edit.request", "week.edit.decide"]],
  ["الطلاب", ["students.manage", "students.directory", "students.roster"]],
  ["التقارير", ["monthly.decide", "insights.view", "reports.export", "reports.supporters", "followup.remind"]],
  ["الإعداد", ["branch.launch", "admin.structure", "admin.settings", "admin.users", "access.manage", "ops.view"]],
  ["التواصل", ["announcements.send", "announcements.all"]],
];
export const isPermission = (x: unknown): x is Permission => typeof x === "string" && x in PERMISSIONS;

/** نطاق البيانات: كل الفروع، أو الفروع المسندة إلى المستخدم فقط (ADR-0006). */
export type DataScope = "all" | "assigned" | "circles";

/**
 * مساحة العمل: أي هيكل واجهة يراه المستخدم (الأقسام والرئيسية). هي شيفرة في الواجهة، والدور الجديد يختار واحدة منها.
 * مساحة جديدة تماماً = شاشات جديدة، وهذا تغيير مشروع في الواجهة وحدها.
 */
export const WORKSPACES = ["supervisor", "manager", "admin"] as const;
export type Workspace = (typeof WORKSPACES)[number];

/** رمز الدور: نص حر يأتي من جدول roles. الأدوار الثلاثة الأولى معرّفة في الترحيل 0009 بأذونات النسخة الأولى نفسها. */
export type Role = string;
export const SYSTEM_ROLES = ["manager", "admin", "supervisor"] as const;

export interface RoleDTO {
  code: Role;
  label: string;
  workspace: Workspace;
  scope: DataScope;
  /** فرع واحد لا يُسند إلا لمستخدم واحد بهذا الدور (قاعدة «مشرف واحد للفرع») */
  onePerBranch: boolean;
  permissions: Permission[];
  /** عدد الحسابات الفعّالة بهذا الدور */
  accounts: number;
}

export interface PermissionOverride {
  permission: Permission;
  effect: "grant" | "revoke";
}

/** الإذن الفعلي: أذونات الدور، ثم ما مُنح للمستخدم، ناقصاً ما سُحب منه. السحب يغلب. */
export function effectivePermissions(rolePermissions: readonly string[], overrides: readonly PermissionOverride[]): Permission[] {
  const out = new Set<Permission>(rolePermissions.filter(isPermission));
  for (const o of overrides) if (o.effect === "grant") out.add(o.permission);
  for (const o of overrides) if (o.effect === "revoke") out.delete(o.permission);
  return PERMISSION_LIST.filter((p) => out.has(p));
}

/** ما يحمله كل مستخدم بعد الدخول: يكفي للتفويض دون الرجوع إلى القاعدة. */
export interface Principal {
  permissions: readonly Permission[];
  /** null = كل الفروع */
  branchIds: readonly number[] | null;
  /** null = كل الحلقات المتاحة بالنطاق؛ مصفوفة لدور المعلم */
  circleIds?: readonly number[] | null;
}

export const can = (p: Pick<Principal, "permissions">, permission: Permission): boolean => p.permissions.includes(permission);

/** الفرع في نطاق المستخدم؟ */
export const inScope = (p: Pick<Principal, "branchIds">, branchId: number): boolean => p.branchIds === null || p.branchIds.includes(branchId);

/** هل الحلقة في نطاق المستخدم؟ نطاق الفروع يمر عبر branchIds؛ نطاق الحلقات يمر عبر circleIds. */
export const inCircleScope = (p: Principal, circleId: number, branchId: number): boolean =>
  p.circleIds !== null && p.circleIds !== undefined
    ? p.circleIds.includes(circleId)
    : inScope(p, branchId);
