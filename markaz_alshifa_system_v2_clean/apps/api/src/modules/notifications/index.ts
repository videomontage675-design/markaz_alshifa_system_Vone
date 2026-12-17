// وحدة الإشعارات (notifications): تملك notifications وpush_subscriptions وnotification_channel_prefs وnotification_deliveries وannouncements.
// لا تستدعيها وحدات الأعمال: تعلن أحداثها، وهذه الوحدة تشترك فيها (application/subscriptions.ts).
export type { NotificationChannel, OutgoingNotification, DeliveryOutcome } from "./application/ports";
export { createNotifier, type Audience, type Notify, type NotifyUsers } from "./application/notifier";
export { subscribeNotifications } from "./application/subscriptions";
export { WebPushChannel, type VapidConfig } from "./infrastructure/channels/web-push";
export { EmailChannel, type MailTransport, type MailMessage } from "./infrastructure/channels/email";
export { lastReminders, unreadCount } from "./infrastructure/inbox";
export { notificationRoutes } from "./http/routes";
