// صندوق الإشعارات (ق-07، ق-09، ADR-0007): كل رفع، وكل منقطع، وكل اعتماد أو إرجاع، وطلبات التعديل والرد عليها.
import { useEffect, useState } from "react";
import { ANNOUNCEMENT_LABELS, can, type NotificationDTO } from "@alshifa/domain";
import type { User } from "../lib/api";
import { href } from "../lib/router";
import { Compose } from "./announcements/Compose";
import { SentDetail, SentList } from "./announcements/Sent";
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
  announcement: "إشعار",
};

/**
 * route: [notifications] الوارد، [notifications, sent] المرسَل، [notifications, sent, id] من قرأ، [notifications, new] إشعار جديد.
 * التبويبان (الشكل 4 في docs/03-design/screens/announcements) لمن يرسل الإشعارات اليدوية أو يرى كل المرسَل.
 */
export function Notifications({ route, user }: { route: string[]; user: User }) {
  const [, tab, id] = route;
  const sender = can(user, "announcements.send") || can(user, "announcements.all");
  if (sender && tab === "new" && can(user, "announcements.send")) return <Compose />;
  if (sender && tab === "sent" && id) return <SentDetail id={Number(id)} />;
  return (
    <>
      <PageHead title="الإشعارات" />
      {sender && (
        <nav className="tabs" aria-label="الإشعارات">
          <a href={href("notifications")} aria-current={tab !== "sent" ? "page" : undefined}>الوارد</a>
          <a href={href("notifications/sent")} aria-current={tab === "sent" ? "page" : undefined}>المرسَل</a>
        </nav>
      )}
      {sender && tab === "sent" ? <SentList user={user} /> : <Inbox />}
    </>
  );
}

function Inbox() {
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
      {(push === "on" || push === "off") && (
        <button className="btn btn-quiet btn-sm inbox-push" onClick={toggle}>{push === "on" ? "إيقاف تنبيهات الجوال" : "تفعيل تنبيهات الجوال"}</button>
      )}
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
        <li key={n.id} className="row note" data-unread={!n.readAt} data-kind={n.announcementKind ?? n.kind}>
          {/* الإشعار اليدوي: نوعه (تعميم، إنذار…) في الشارة، فلا يُكرر في العنوان */}
          <span className="kind">{n.announcementKind ? ANNOUNCEMENT_LABELS[n.announcementKind] : KIND[n.kind]}</span>
          {(() => {
            const title = n.announcementKind ? n.title.replace(`${ANNOUNCEMENT_LABELS[n.announcementKind]} `, "") : n.title;
            return n.link ? <a className="row-main" href={n.link}><span className="title">{title}</span><span className="sub">{n.body}</span></a>
              : <div className="row-main"><span className="title">{title}</span><span className="sub">{n.body}</span></div>;
          })()}
          <time className="state" dateTime={n.createdAt}>{dateTime(n.createdAt)}</time>
        </li>
      ))}
    </ul>
  );
}
