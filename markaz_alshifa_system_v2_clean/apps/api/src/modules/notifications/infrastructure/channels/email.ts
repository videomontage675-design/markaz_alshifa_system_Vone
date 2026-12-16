// قناة البريد الإلكتروني (سيناريو 1): محوّل جاهز لمنفذ NotificationChannel، ولا يعمل حتى يُختار مزوّد الإرسال.
//
// ⚠ قرار مفتوح لصاحب المشروع: البريد خارج نطاق الإصدار الأول (أ-8 حصر الإشعار في النظام، وج-6 اشترط «دون كلفة»).
//   لا مكتبة SMTP في الاعتماديات، ولا مزوّد مختار. لذلك MailTransport منفذ بلا تطبيق تشغيلي هنا:
//   عند القرار يُضاف ملف واحد يطبّقه (SMTP، أو واجهة مزوّد)، ويُمرَّر في main/app.ts. لا يُمسّ غير ذلك.
import type { Queryable } from "../../../../shared/db/db";
import { emailsOf } from "../../../identity/index";
import type { DeliveryOutcome, NotificationChannel, OutgoingNotification } from "../../application/ports";

export interface MailMessage { to: string; subject: string; text: string }

/** منفذ الإرسال الفعلي. التطبيق التشغيلي (SMTP أو مزوّد) قرار مفتوح. */
export interface MailTransport {
  send(message: MailMessage): Promise<void>;
}

export class EmailChannel implements NotificationChannel {
  readonly id = "email";
  /** [افتراض] البريد اختياري: لا يُرسل إلا لمن فعّله بنفسه، لأن الصندوق هو المرجع ولا نريد إغراق البريد. */
  readonly defaultOn = false;

  /** appUrl: عنوان الواجهة، ليصير رابط الإشعار (#/…) رابطاً كاملاً في الرسالة. */
  constructor(private readonly transport: MailTransport | null, private readonly appUrl: string) {}

  get enabled(): boolean { return this.transport !== null; }

  async deliver(q: Queryable, batch: OutgoingNotification[]): Promise<DeliveryOutcome[]> {
    const transport = this.transport;
    if (!transport) return batch.map((n) => ({ notificationId: n.id, status: "skipped" as const }));
    const emails = await emailsOf(q, [...new Set(batch.map((n) => n.userId))]);
    return Promise.all(batch.map(async (n): Promise<DeliveryOutcome> => {
      const to = emails.get(n.userId);
      if (!to) return { notificationId: n.id, status: "skipped" };
      try {
        const link = n.link ? `\n\n${this.appUrl.replace(/\/$/, "")}/${n.link}` : "";
        await transport.send({ to, subject: n.title, text: `${n.body}${link}` });
        return { notificationId: n.id, status: "sent" };
      } catch (e) {
        return { notificationId: n.id, status: "failed", error: (e as Error).message };
      }
    }));
  }
}
