// الجلسات (ADR-0006): رمز عشوائي يحمله العميل، ويُحفظ مجزّأً في القاعدة، ويمكن إبطاله.
import { createHash, randomBytes } from "node:crypto";
import type { SessionUser } from "@alshifa/domain";
import { one, type Queryable } from "../../../shared/db/db";
import { loadAccess } from "../../access/index";
import { passwordChangeEnabled } from "../../organization/index";

/** أطول من مدة العمل دون اتصال (7 أيام) بهامش واسع. [يُراجع في LLD/08] */
export const SESSION_DAYS = 30;

/** المستخدم بعد التحقق من الجلسة: هويته، ودوره، وإذنه الفعلي، ونطاق فروعه (من وحدة access). */
export type AuthUser = SessionUser;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function revokeOtherSessions(q: Queryable, userId: number, currentToken: string): Promise<void> {
  await q.query(
    "update sessions set revoked_at = now() where user_id = $1 and token_hash <> $2 and revoked_at is null",
    [userId, sha256(currentToken)],
  );
}

export async function createSession(q: Queryable, userId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await q.query(
    `insert into sessions (user_id, token_hash, expires_at)
     values ($1, $2, now() + make_interval(days => $3))`,
    [userId, sha256(token), SESSION_DAYS],
  );
  return token;
}

export async function revokeSession(q: Queryable, token: string): Promise<void> {
  await q.query("update sessions set revoked_at = now() where token_hash = $1 and revoked_at is null", [sha256(token)]);
}

export async function loadUser(q: Queryable, userId: number): Promise<AuthUser | undefined> {
  const u = await one<{ id: number; username: string; display_name: string; role: string; must_change_password: boolean }>(
    q, "select id, username, display_name, role, must_change_password from users where id = $1 and is_active", [userId],
  );
  if (!u) return undefined;
  // لا سؤال عن الدور بالاسم هنا: النطاق والأذونات من جدول الأدوار والاستثناءات
  const [a, canChangePassword] = await Promise.all([
    loadAccess(q, u.id, u.role),
    passwordChangeEnabled(q),
  ]);
  return {
    id: u.id, username: u.username, displayName: u.display_name,
    role: u.role, roleLabel: a.roleLabel, workspace: a.workspace, permissions: a.permissions,
    branchIds: a.branchIds, circleIds: a.circleIds, mustChangePassword: u.must_change_password,
    passwordChangeEnabled: canChangePassword,
  };
}

export async function resolveSession(q: Queryable, token: string): Promise<AuthUser | undefined> {
  const s = await one<{ id: number; user_id: number }>(
    q,
    `select id, user_id from sessions
      where token_hash = $1 and revoked_at is null and expires_at > now()`,
    [sha256(token)],
  );
  if (!s) return undefined;
  await q.query("update sessions set last_seen_at = now() where id = $1", [s.id]);
  return loadUser(q, s.user_id);
}
