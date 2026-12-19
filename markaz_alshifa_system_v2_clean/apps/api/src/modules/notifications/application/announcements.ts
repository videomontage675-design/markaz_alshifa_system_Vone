// الإشعارات اليدوية (قرار صاحب المشروع، 17 ديسمبر 2026): تعميم أو توجيه أو إنذار يكتبه شخص، باتجاه واحد.
//   - يرسل صاحب إذن announcements.send (المديرة والمشرفون).
//   - من نطاقه كل الفروع (المديرة) يرسل إلى أي حساب. والمشرف إلى الحسابات المسندة إلى فروعه، وإلى المديرة؛
//     لا إلى مشرف فرع آخر.
//   - من قرأ: المرسِل وحده، وصاحب إذن announcements.all (المديرة) يرى كل ما أُرسل في المركز.
// القراءة هي read_at في صندوق المستلم: لا جدول قراءة ثانٍ.
import {
  ANNOUNCEMENT_KINDS, ANNOUNCEMENT_LABELS, ANNOUNCEMENT_MAX, can, type AnnouncementKind, type AnnouncementOptions,
  type AnnouncementReads, type AnnouncementTarget, type SentAnnouncement, type SessionUser,
} from "@alshifa/domain";
import { one, type Db, type Queryable } from "../../../shared/db/db";
import type { BackgroundRunner } from "../../../shared/events";
import { badRequest, forbidden, int, notFound, oneOf, str } from "../../../shared/http";
import { authorize, holders } from "../../access/index";
import type { NotifyUsers } from "./notifier";

/** قراءة «إلى من» من جسم الطلب بأمان. */
export function parseTarget(v: unknown): AnnouncementTarget {
  const t = v as { type?: unknown; roles?: unknown; branchIds?: unknown; userIds?: unknown } | null;
  const type = oneOf(t?.type, ["all", "roles", "branches", "users"] as const, "المستلمون");
  const list = (x: unknown, what: string) => {
    if (!Array.isArray(x) || !x.length || x.length > 500) throw badRequest(`اختر ${what}.`);
    return x;
  };
  switch (type) {
    case "all": return { type };
    case "roles": return { type, roles: list(t!.roles, "دوراً").map((r) => str(r, "الدور", 40)) };
    case "branches": return { type, branchIds: list(t!.branchIds, "فرعاً").map((x) => int(x, "الفرع", 1)) };
    case "users": return { type, userIds: list(t!.userIds, "شخصاً").map((x) => int(x, "الحساب", 1)) };
  }
}

/** من يجوز للمرسِل أن يراسله. null: كل الحسابات الفعّالة (نطاقه كل الفروع). */
async function usersInBranches(q: Queryable, branchIds: number[]) {
  return q.query<{ id: number }>(
    `select distinct u.id from users u
       left join user_branches ub on ub.user_id = u.id
       left join user_circles uc on uc.user_id = u.id
       left join circles c on c.id = uc.circle_id
      where u.is_active and (ub.branch_id = any($1::smallint[]) or c.branch_id = any($1::smallint[]))`,
    [branchIds],
  );
}

async function allowedFor(q: Queryable, user: SessionUser): Promise<Set<number> | null> {
  if (user.branchIds === null) return null;
  const inBranches = await usersInBranches(q, user.branchIds);
  // والمديرة: من يعتمد التقارير الشهرية (الجمهور نفسه في الإشعارات التلقائية)
  return new Set([...inBranches.map((r) => r.id), ...await holders(q, "monthly.decide")]);
}

/** المستلمون الفعليون، مقيّدين بنطاق المرسِل ودونه هو. */
export async function resolveRecipients(q: Queryable, user: SessionUser, target: AnnouncementTarget): Promise<number[]> {
  const allowed = await allowedFor(q, user);
  let ids: number[];
  switch (target.type) {
    case "all":
      ids = (await q.query<{ id: number }>("select id from users where is_active")).map((r) => r.id);
      break;
    case "roles":
      ids = (await q.query<{ id: number }>("select id from users where is_active and role = any($1::text[])", [target.roles])).map((r) => r.id);
      break;
    case "branches":
      if (user.branchIds && target.branchIds.some((b) => !user.branchIds!.includes(b))) throw forbidden();
      ids = (await usersInBranches(q, target.branchIds)).map((r) => r.id);
      break;
    case "users":
      // اختيار صريح لشخص خارج النطاق: يُرفض، لا يُتجاهل بصمت
      if (allowed && target.userIds.some((id) => !allowed.has(id))) throw forbidden();
      ids = (await q.query<{ id: number }>("select id from users where is_active and id = any($1::int[])", [target.userIds])).map((r) => r.id);
      break;
  }
  return [...new Set(ids)].filter((id) => id !== user.id && (!allowed || allowed.has(id)));
}

/** ما يُعرض في نموذج الكتابة: الأدوار، والفروع، والأشخاص الذين يجوز اختيارهم. */
export async function announcementOptions(q: Queryable, user: SessionUser): Promise<AnnouncementOptions> {
  authorize(user, "announcements.send");
  const allowed = await allowedFor(q, user);
  const [roles, branches, users] = await Promise.all([
    q.query<{ code: string; label: string }>("select code, label from roles order by is_system desc, code"),
    q.query<{ id: number; name: string }>(
      "select id, name from branches where status = 'active' and ($1::smallint[] is null or id = any($1)) order by id", [user.branchIds]),
    q.query<{ id: number; name: string; roleLabel: string }>(
      `select u.id, u.display_name as name, r.label as "roleLabel" from users u join roles r on r.code = u.role
        where u.is_active and u.id <> $1 order by r.is_system desc, u.id`, [user.id]),
  ]);
  return { roles, branches, users: allowed ? users.filter((u) => allowed.has(u.id)) : users };
}

const toLabel = async (q: Queryable, t: AnnouncementTarget, count: number): Promise<string> => {
  switch (t.type) {
    case "all": return "الجميع";
    case "roles": return (await q.query<{ label: string }>("select label from roles where code = any($1::text[]) order by code", [t.roles])).map((r) => r.label).join("، ");
    case "branches": return (await q.query<{ name: string }>("select name from branches where id = any($1::smallint[]) order by id", [t.branchIds])).map((r) => r.name).join("، ");
    case "users": return count === 1
      ? (await one<{ name: string }>(q, "select display_name as name from users where id = $1", [t.userIds[0]]))?.name ?? "شخص واحد"
      : `${count} أشخاص`;
  }
};

export interface AnnouncementDeps { db: Db; notifyUsers: NotifyUsers; background: BackgroundRunner }

export async function sendAnnouncement(deps: AnnouncementDeps, user: SessionUser, b: Record<string, unknown>): Promise<SentAnnouncement> {
  authorize(user, "announcements.send");
  const kind = oneOf(b.kind, ANNOUNCEMENT_KINDS, "النوع") as AnnouncementKind;
  const body = str(b.body, "النص", ANNOUNCEMENT_MAX);
  const target = parseTarget(b.target);
  const after: (() => Promise<void>)[] = [];
  const id = await deps.db.tx(async (q) => {
    const recipients = await resolveRecipients(q, user, target);
    if (!recipients.length) throw badRequest("لا مستلمين لهذا الاختيار.");
    const [a] = await q.query<{ id: number }>(
      "insert into announcements (sender_id, kind, body, target) values ($1, $2, $3, $4) returning id",
      [user.id, kind, body, JSON.stringify({ ...target, label: await toLabel(q, target, recipients.length) })]);
    const r = await deps.notifyUsers(q, recipients, {
      kind: "announcement", title: `${ANNOUNCEMENT_LABELS[kind]} من ${user.displayName}`, body,
      link: "#/notifications", dedupeKey: `ann:${a!.id}`, announcementId: a!.id,
    });
    if (r.after) after.push(r.after);
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'announcement_send', 'announcement', $2, $3)",
      [user.id, String(a!.id), JSON.stringify({ kind, recipients: recipients.length })]);
    return a!.id;
  });
  for (const job of after) deps.background(job);
  return (await sent(deps.db, user, id))[0]!;
}

/** المرسَل: ما أرسله المستخدم، أو كل المرسَل لصاحب announcements.all. الأحدث أولاً. */
async function sent(q: Queryable, user: SessionUser, id: number | null = null): Promise<SentAnnouncement[]> {
  const rows = await q.query<{ id: number; kind: AnnouncementKind; body: string; sent_at: Date; sender: string; target: { label?: string }; total: number; read: number }>(
    `select a.id, a.kind, a.body, a.created_at as sent_at, u.display_name as sender, a.target,
            count(n.id)::int as total, count(n.read_at)::int as read
       from announcements a join users u on u.id = a.sender_id left join notifications n on n.announcement_id = a.id
      where ($1::boolean or a.sender_id = $2) and ($3::bigint is null or a.id = $3)
      group by a.id, u.display_name order by a.created_at desc, a.id desc limit 100`,
    [can(user, "announcements.all"), user.id, id]);
  return rows.map((r) => ({
    id: r.id, kind: r.kind, body: r.body, sentAt: r.sent_at.toISOString(), sender: r.sender,
    to: r.target.label ?? "", total: r.total, read: r.read,
  }));
}

export async function sentAnnouncements(q: Queryable, user: SessionUser): Promise<SentAnnouncement[]> {
  if (!can(user, "announcements.send") && !can(user, "announcements.all")) throw forbidden();
  return sent(q, user);
}

/** من قرأ ومن لم يقرأ: للمرسِل وحده، ولصاحب announcements.all. */
export async function announcementReads(q: Queryable, user: SessionUser, id: number): Promise<AnnouncementReads> {
  const [announcement] = await sent(q, user, id);
  if (!announcement) {
    if (await one(q, "select 1 from announcements where id = $1", [id])) throw forbidden();
    throw notFound("الإشعار غير موجود.");
  }
  const recipients = await q.query<{ id: number; name: string; readAt: Date | null }>(
    `select u.id, u.display_name as name, n.read_at as "readAt" from notifications n join users u on u.id = n.user_id
      where n.announcement_id = $1 order by n.read_at is null, n.read_at, u.id`, [id]);
  return { announcement, recipients: recipients.map((r) => ({ ...r, readAt: r.readAt ? r.readAt.toISOString() : null })) };
}
