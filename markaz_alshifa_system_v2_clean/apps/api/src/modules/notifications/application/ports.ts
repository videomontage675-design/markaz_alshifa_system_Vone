// منفذ قناة الإشعار (ADR-0016 «منفذ Notify»، ويوسّعه ADR-0017 المقترح إلى قنوات متعددة).
// الصندوق الداخلي ليس قناة: هو المرجع، ويُكتب دائماً داخل معاملة الحدث (ADR-0007).
// القناة تُسلِّم نسخة من الإشعار خارج التطبيق بعد نجاح المعاملة. قناة جديدة = ملف واحد يطبّق هذه الواجهة + سطر في main/app.ts.
import type { Queryable } from "../../../shared/db/db";

export interface OutgoingNotification {
  id: number;
  userId: number;
  kind: string;
  title: string;
  body: string;
  link: string | null;
}

export type DeliveryStatus = "sent" | "failed" | "skipped";

export interface DeliveryOutcome {
  notificationId: number;
  status: DeliveryStatus;
  error?: string;
}

export interface NotificationChannel {
  /** رمز ثابت: يُحفظ في notification_deliveries وnotification_channel_prefs */
  readonly id: string;
  /** القناة مضبوطة (مفاتيح، مزوّد)؟ غير المضبوطة لا يُسجَّل لها تسليم، كما كان Web Push دون مفاتيح VAPID. */
  readonly enabled: boolean;
  /** تعمل لمن لم يحدد تفضيله لهذه القناة؟ */
  readonly defaultOn: boolean;
  /** يُستدعى بعد نجاح المعاملة. q اتصال عادي لا معاملة. فشل إشعار لا يوقف غيره. */
  deliver(q: Queryable, batch: OutgoingNotification[]): Promise<DeliveryOutcome[]>;
}
