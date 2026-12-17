// الصندوق الداخلي (ADR-0007): المرجع لكل إشعار. هذه الوحدة وحدها تكتب notifications.
import type { NotificationDTO } from "@alshifa/domain";
import type { Queryable } from "../../../shared/db/db";
import type { OutgoingNotification } from "../application/ports";

export interface NewNotification {
  kind: string;
  title: string;
  body: string;
  link?: string;
  /** يمنع تكرار الإشعار نفسه للمستخدم نفسه */
  dedupeKey?: string;
  /** مرجع الحدث للاستعلام عنه (بدل استخراجه من dedupeKey) */
  ref?: { branchId?: number; week?: string };
  /** الإشعار اليدوي الذي جاء منه هذا السطر (قراءته = read_at هنا) */
  announcementId?: number;
}

export async function insertInbox(q: Queryable, userIds: number[], n: NewNotification): Promise<OutgoingNotification[]> {
  if (!userIds.length) return [];
  return q.query<OutgoingNotification>(
    `insert into notifications (user_id, kind, title, body, link, dedupe_key, ref_branch_id, ref_week, announcement_id)
     select u, $2, $3, $4, $5, $6, $7, $8, $9 from unnest($1::int[]) as u
     on conflict (user_id, dedupe_key) do nothing
     returning id, user_id as "userId", kind, title, body, link`,
    [[...new Set(userIds)], n.kind, n.title, n.body, n.link ?? null, n.dedupeKey ?? null, n.ref?.branchId ?? null, n.ref?.week ?? null, n.announcementId ?? null],
  );
}

/** آخر مئة تنبيه للمستخدم. */
export const listNotifications = (q: Queryable, userId: number) => q.query<NotificationDTO>(
  `select n.id, n.kind, n.title, n.body, n.link, a.kind as "announcementKind", n.created_at as "createdAt", n.read_at as "readAt"
     from notifications n left join announcements a on a.id = n.announcement_id
    where n.user_id = $1 order by n.created_at desc, n.id desc limit 100`, [userId]);

/** ids: تنبيهات بعينها، أو null للكل. */
export const markRead = (q: Queryable, userId: number, ids: number[] | null) => q.query(
  `update notifications set read_at = now() where user_id = $1 and read_at is null and ($2::bigint[] is null or id = any($2))`,
  [userId, ids]);

export async function unreadCount(q: Queryable, userId: number): Promise<number> {
  const [r] = await q.query<{ n: number }>("select count(*)::int as n from notifications where user_id = $1 and read_at is null", [userId]);
  return r?.n ?? 0;
}

/** آخر تذكير بكشوف أسبوع لكل فرع: للوحة المتابعة (كانت تقرأ الفرع والأسبوع من نص dedupe_key). */
export const lastReminders = (q: Queryable, weekStart: string) => q.query<{ branchId: number; at: Date }>(
  `select ref_branch_id as "branchId", max(created_at) as at from notifications
    where kind = 'upload_reminder' and ref_week = $1 group by ref_branch_id`, [weekStart]);
