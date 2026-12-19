// التفويض (ADR-0006 + ADR-0017): الموضع الوحيد الذي يجيب «هل يُسمح؟».
// كل حالة استخدام تسأل عن إذن بعينه، لا عن دور. والنطاق (الفروع) يُسأل عنه هنا أيضاً.
import { can, inCircleScope, inScope, type Permission, type Principal } from "@alshifa/domain";
import { forbidden } from "../../../shared/http";

/** يرفض إن لم يملك المستخدم الإذن. */
export function authorize(user: Pick<Principal, "permissions">, permission: Permission): void {
  if (!can(user, permission)) throw forbidden();
}

/** يرفض إن لم يملك أياً من الأذونات (مسار يخدم مهمتين، مثل التصدير للمديرة والمشرف). */
export function authorizeAny(user: Pick<Principal, "permissions">, ...permissions: Permission[]): void {
  if (!permissions.some((p) => can(user, p))) throw forbidden();
}

/** يرفض إن كان الفرع خارج نطاق المستخدم. */
export function authorizeBranch(user: Pick<Principal, "branchIds">, branchId: number): void {
  if (!inScope(user, branchId)) throw forbidden();
}

/** يرفض إن كانت الحلقة خارج نطاق المستخدم؛ يشمل نطاق الدور على مستوى الحلقات. */
export function authorizeCircle(user: Principal, circleId: number, branchId: number): void {
  if (!inCircleScope(user, circleId, branchId)) throw forbidden();
}
