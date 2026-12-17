// من يُبلَّغ بماذا: الموضع الوحيد لنص الإشعار ومستلميه. كان موزعاً على ست وحدات (weeks، dropouts، edit-requests،
// monthly، launch، follow-up)، كل واحدة تكتب نصها وتسأل managerIds()/supervisorIds() عن الدور بالاسم.
// النصوص هنا هي نصوص النسخة الأولى حرفاً بحرف.
import { EDIT_FIELD_LABELS, monthLabel, percentText, saturdayLabel, weekLabel } from "@alshifa/domain";
import type { EventBus } from "../../../shared/events";
import type { Audience, Notify } from "./notifier";

// ─── الجماهير: بالإذن لا بالدور ─────────────────────────────────────
/** الإدارة: من يعتمد التقارير الشهرية (المديرة اليوم). */
const management: Audience = { permission: "monthly.decide" };
/** من يقرر طلبات تعديل الكشوف. */
const editDeciders: Audience = { permission: "week.edit.decide" };
/** من يرفع كشوف الفرع (مشرفه اليوم). */
const branchUploaders = (branchId: number): Audience => ({ permission: "week.submit", branchId });

export function subscribeNotifications(bus: EventBus, notify: Notify): void {
  // ق-07: إشعار الإدارة بكل رفع
  bus.on("WeekSubmitted", (q, e) => notify(q, [management], {
    kind: "week_submitted",
    title: `رُفع أسبوع ${e.circleName}`,
    body: `فرع ${e.branchName}، ${weekLabel(e.weekStart)}، الحضور ${percentText(e.attendanceRate)}` +
      (e.revision > 1 ? ` (رفع معدّل رقم ${e.revision})` : ""),
    link: `#/report/week/${e.circleId}/${e.weekStart}`,
    dedupeKey: `week:${e.submissionId}:${e.revision}`,
  }));

  // ق-09، R11: المنقطع، للمشرف والإدارة
  bus.on("StudentReachedDropout", (q, e) => notify(q, [branchUploaders(e.branchId), management], {
    kind: "dropout",
    title: `انقطاع: ${e.studentName}`,
    body: `غاب ${e.weeks} أسابيع متتالية دون عذر. حلقة ${e.circleName}، فرع ${e.branchName}. ` +
      `جوال ولي الأمر: ${e.guardianPhone ?? "غير مسجل"}`,
    link: `#/circle/${e.circleId}`,
    dedupeKey: `dropout:${e.studentId}:${e.weekStart}`,
  }));

  // R20: طلب تعديل كشف مقفل، وقرار المديرة فيه
  bus.on("WeekEditRequested", (q, e) => notify(q, [editDeciders], {
    kind: "edit_requested",
    title: `طلب تعديل كشف ${e.circleName}`,
    body: `فرع ${e.branchName}، ${weekLabel(e.weekStart)}. الخطأ في: ${e.fields.map((f) => EDIT_FIELD_LABELS[f]).join("، ")}.`,
    link: "#/",
    dedupeKey: `edit-req:${e.requestId}`,
  }));
  bus.on("WeekEditDecided", (q, e) => notify(q, [branchUploaders(e.branchId)], e.allowed ? {
    kind: "edit_allowed",
    title: `سُمح بتعديل كشف ${e.circleName}`,
    body: `${weekLabel(e.weekStart)}. عدّله ثم ارفعه من جديد.`,
    link: `#/week/${e.circleId}/${e.weekStart}`,
    dedupeKey: `edit-res:${e.requestId}`,
  } : {
    kind: "edit_denied",
    title: `لم توافق المديرة على تعديل كشف ${e.circleName}`,
    body: `${weekLabel(e.weekStart)}. الكشف باقٍ كما رفعته.`,
    link: `#/report/week/${e.circleId}/${e.weekStart}`,
    dedupeKey: `edit-res:${e.requestId}`,
  }));

  // R21: التقرير الشهري
  bus.on("MonthlyApproved", (q, e) => notify(q, [branchUploaders(e.branchId)], {
    kind: "monthly_approved", title: `اعتُمد تقرير ${monthLabel(e.month)}`,
    body: `${e.circleName}، فرع ${e.branchName}.`, link: `#/month/${e.circleId}/${e.month}`,
    dedupeKey: `monthly-ok:${e.circleId}:${e.month}`,
  }));
  bus.on("MonthlyBatchApproved", (q, e) => notify(q, [branchUploaders(e.branchId)], {
    kind: "monthly_approved", title: `اعتُمدت تقارير ${monthLabel(e.month)}`,
    body: `فرع ${e.branchName}: ${e.circles.map((c) => c.name).join("، ")}.`, link: `#/monthly/${e.month}`,
    dedupeKey: `monthly-ok:${e.circles.map((c) => c.id).join("+")}:${e.month}`,
  }));
  bus.on("MonthlyReturned", (q, e) => notify(q, [branchUploaders(e.branchId)], {
    kind: "monthly_returned", title: `أُعيد تقرير ${monthLabel(e.month)}`,
    body: `${e.circleName}: ${e.note}`, link: `#/month/${e.circleId}/${e.month}`,
    dedupeKey: `monthly-ret:${e.circleId}:${e.month}:${e.at}`,
  }));

  // R27: بداية الفرع في النظام، وإعلان تقريره رسمياً
  bus.on("BranchLaunchChanged", (q, e) => notify(q, [branchUploaders(e.branchId)], e.liveFrom ? {
    kind: "branch_launch",
    title: `يبدأ فرع ${e.branchName} في النظام ${saturdayLabel(e.liveFrom)}`,
    body: "من ذلك الأسبوع تُرفع كشوف حلقاتك من التطبيق، ولا يُرفع أسبوع قبله. وأرسل تقريرك الشهري القديم كالمعتاد حتى تعلن المديرة أن تقرير النظام هو الرسمي.",
    link: "#/", dedupeKey: `launch:${e.branchId}:${e.liveFrom}:${e.at}`,
  } : {
    kind: "branch_launch",
    title: `أُلغي موعد بداية فرع ${e.branchName} في النظام`,
    body: "ستحدد المديرة موعداً جديداً. استمر على طريقتك الحالية حتى ذلك الحين.",
    link: "#/", dedupeKey: `launch:${e.branchId}:none:${e.at}`,
  }));
  bus.on("BranchOfficialChanged", (q, e) => notify(q, [branchUploaders(e.branchId)], e.official ? {
    kind: "branch_official",
    title: `تقرير النظام هو الرسمي لفرع ${e.branchName}`,
    body: "لا حاجة بعد الآن لإرسال التقرير الشهري عبر واتساب. التقرير المعتمد في النظام هو الرسمي.",
    link: "#/", dedupeKey: `official:${e.branchId}:${e.at}`,
  } : {
    kind: "branch_official",
    title: `عاد فرع ${e.branchName} إلى مرحلة المقارنة`,
    body: "أرسل تقريرك الشهري القديم بجانب النظام حتى تعلن المديرة أن تقرير النظام هو الرسمي.",
    link: "#/", dedupeKey: `comparing:${e.branchId}:${e.at}`,
  }));

  // ق-08: تذكير مشرف الفرع بكشوف لم تُرفع، مرة في اليوم
  bus.on("UploadReminderRequested", (q, e) => notify(q, [branchUploaders(e.branchId)], {
    kind: "upload_reminder", title: `تذكير: كشوف ${weekLabel(e.weekStart)}`,
    body: `فرع ${e.branchName}: لم يُرفع كشف ${e.missing.join("، ")}.`,
    link: e.current ? "#/" : `#/at/${e.weekStart}`,
    dedupeKey: `remind:${e.branchId}:${e.weekStart}:${e.day}`,
    ref: { branchId: e.branchId, week: e.weekStart },
  }));
}
