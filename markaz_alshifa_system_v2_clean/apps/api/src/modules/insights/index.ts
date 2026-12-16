// وحدة القراءة (insights): لا تملك جدولاً ولا تكتب فيه (ADR-0016). تقرأ عبر الواجهات العامة للوحدات الأخرى،
// وتعلن UploadReminderRequested (التذكير قرار متابعة، والإشعار نفسه لوحدة الإشعارات).
export { insightsRoutes } from "./http/routes";
