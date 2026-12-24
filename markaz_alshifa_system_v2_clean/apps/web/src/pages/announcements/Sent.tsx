// المرسَل (الشكل 4 في docs/03-design/screens/announcements/options.png): لكل إشعار يدوي من قرأه، وزر «+ إشعار».
// المرسِل يرى ما أرسله، والمديرة (announcements.all) ترى كل المرسَل في المركز.
import { useState } from "react";
import { ANNOUNCEMENT_LABELS, can, type AnnouncementReads, type SentAnnouncement } from "@alshifa/domain";
import type { User } from "../../lib/api";
import { useFetch } from "../../lib/useFetch";
import { href } from "../../lib/router";
import { dateTime } from "../../lib/format";
import { Empty, Notice } from "../../components/ui";
import { takeSentFlash } from "./Compose";

export function SentList({ user }: { user: User }) {
  const { data, error } = useFetch<{ items: SentAnnouncement[] }>("/announcements/sent");
  const [flash] = useState(takeSentFlash);
  return (
    <>
      {flash && <Notice tone="ok">{flash}</Notice>}
      {error && !data && <Notice tone="error">{error}</Notice>}
      {data && (data.items.length === 0 ? <Empty>لم يُرسل شيء بعد.</Empty> : (
        <ul className="sent-cards">{data.items.map((a) => (
          <li key={a.id}>
            <a className="sent-card" href={href(`notifications/sent/${a.id}`)}>
              <span className="sent-meta">
                <span className="kind-chip" data-kind={a.kind}>{ANNOUNCEMENT_LABELS[a.kind]}</span>
                <span>{a.to}</span>
                {a.sender !== user.displayName && <span>· من {a.sender}</span>}
                <time dateTime={a.sentAt}>· {dateTime(a.sentAt)}</time>
              </span>
              <strong className="sent-body">{a.body}</strong>
              <span className="read-meter" aria-hidden><i style={{ width: `${a.total ? (a.read / a.total) * 100 : 0}%` }} /></span>
              <span className="sub">قرأه <span className="num">{a.read}</span> من <span className="num">{a.total}</span></span>
            </a>
          </li>
        ))}</ul>
      ))}
      {can(user, "announcements.send") && <a className="fab" href={href("notifications/new")}>+ إشعار</a>}
    </>
  );
}

/** من قرأ ومن لم يقرأ */
export function SentDetail({ id }: { id: number }) {
  const { data, error } = useFetch<AnnouncementReads>(`/announcements/${id}`);
  if (error && !data) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="sub" role="status">جارٍ التحميل…</p>;
  const { announcement: a, recipients } = data;
  const read = recipients.filter((r) => r.readAt);
  const unread = recipients.filter((r) => !r.readAt);
  return (
    <section className="sent-detail">
      <a className="back" href={href("notifications/sent")}>المرسَل</a>
      <span className="sent-meta"><span className="kind-chip" data-kind={a.kind}>{ANNOUNCEMENT_LABELS[a.kind]}</span><span>{a.to}</span>
        <time dateTime={a.sentAt}>· {dateTime(a.sentAt)}</time></span>
      <p className="sent-body">{a.body}</p>
      <div className="acc-block">
        <h3>قرأ <span className="num">{read.length}</span></h3>
        {read.length ? <ul className="reader-list">{read.map((r) => <li key={r.id}><span>{r.name}</span><time dateTime={r.readAt!}>{dateTime(r.readAt!)}</time></li>)}</ul> : <p className="sub">—</p>}
      </div>
      <div className="acc-block">
        <h3>لم يقرأ <span className="num">{unread.length}</span></h3>
        {unread.length ? <ul className="reader-list dim">{unread.map((r) => <li key={r.id}><span>{r.name}</span></li>)}</ul> : <p className="sub">—</p>}
      </div>
    </section>
  );
}
