// صندوق الإشعارات (ق-07، ق-09، ADR-0007): كل رفع، وكل منقطع، وكل اعتماد أو إرجاع، وطلبات التعديل والرد عليها.
import { useEffect, useState } from "react";
import type { NotificationDTO } from "@alshifa/domain";
import { api, errorText } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { refresh, updateData } from "../lib/sync";
import { dateTime } from "../lib/format";
import { disablePush, enablePush, pushStatus } from "../lib/push";
import { Empty, Notice, PageHead, SectionHead } from "../components/ui";

const KIND: Record<NotificationDTO["kind"], string> = {
  week_submitted: "رفع أسبوع",
  dropout: "منقطع",
  monthly_submitted: "تقرير شهري",
  monthly_approved: "اعتماد",
  monthly_returned: "إرجاع",
  edit_requested: "طلب تعديل",
  edit_allowed: "سُمح بالتعديل",
  edit_denied: "لم يُسمح",
  upload_reminder: "تذكير",
  branch_launch: "بداية الفرع",
  branch_official: "التقرير الرسمي",
};

export function Notifications() {
  const { data, error, staleAt } = useFetch<{ items: NotificationDTO[] }>("/notifications");
  const [push, setPush] = useState<Awaited<ReturnType<typeof pushStatus>> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { void pushStatus().then(setPush).catch(() => setPush(null)); }, []);
  // فتح الصندوق = قراءة ما فيه
  useEffect(() => {
    if (!data?.items.some((n) => !n.readAt)) return;
    void refresh(); // الإشعار يعني أن شيئاً تغيّر في الخادم: كشف فُتح أو رُفع
    void api("/notifications/read", { body: {} }).then(() => updateData((b) => ({ ...b, unreadNotifications: 0 }))).catch(() => undefined);
  }, [data]);

  const toggle = async () => {
    setMsg(null);
    try {
      if (push === "on") { await disablePush(); setPush("off"); } else { await enablePush(); setPush("on"); }
    } catch (e) { setMsg(e instanceof Error ? e.message : errorText(e)); }
  };

  return (
    <>
      <PageHead title="الإشعارات" actions={push === "on" || push === "off" ? (
        <button className="btn btn-quiet btn-sm" onClick={toggle}>{push === "on" ? "إيقاف تنبيهات الجوال" : "تفعيل تنبيهات الجوال"}</button>
      ) : undefined} />
      {push === "denied" && <Notice>منعتَ التنبيهات في هذا المتصفح. فعّلها من إعدادات المتصفح إن أردتها، والصندوق هنا يعمل في كل حال.</Notice>}
      {msg && <Notice tone="error">{msg}</Notice>}
      {staleAt && <Notice>دون اتصال: هذه آخر إشعارات محفوظة.</Notice>}
      {error && !data && <Notice tone="error">{error}</Notice>}
      {data && (data.items.length === 0 ? <Empty>لا إشعارات بعد. يصلك هنا كل رفع أسبوع وكل تنبيه منقطع.</Empty> : (
        <>
          {[["جديدة", data.items.filter((n) => !n.readAt)], ["سابقة", data.items.filter((n) => n.readAt)]].map(([title, list]) =>
            (list as NotificationDTO[]).length > 0 && (
              <section key={title as string} className="group">
                <SectionHead title={title as string} count={(list as NotificationDTO[]).length} />
                <NoteRows items={list as NotificationDTO[]} />
              </section>
            ))}
        </>
      ))}
    </>
  );
}

function NoteRows({ items }: { items: NotificationDTO[] }) {
  return (
    <ul className="rows notes">
      {items.map((n) => (
        <li key={n.id} className="row note" data-unread={!n.readAt} data-kind={n.kind}>
          <span className="kind">{KIND[n.kind]}</span>
          {n.link ? <a className="row-main" href={n.link}><span className="title">{n.title}</span><span className="sub">{n.body}</span></a>
            : <div className="row-main"><span className="title">{n.title}</span><span className="sub">{n.body}</span></div>}
          <time className="state" dateTime={n.createdAt}>{dateTime(n.createdAt)}</time>
        </li>
      ))}
    </ul>
  );
}
