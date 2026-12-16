// وحدة الشهر (monthly): تملك monthly_reports. تعلن: MonthlyApproved، MonthlyBatchApproved، MonthlyReturned.
// لا تقرأ داخل موضع الحفظ: تمرّر Range من سجلات الأسبوع إلى التقرير كما هو (سيناريو 4 لا يصلها).
export { computeMonthly, getMonthly, isMonthApproved, listMonthly, reopenIfReturned } from "./application/monthly";
export { monthlyRoutes } from "./http/routes";
