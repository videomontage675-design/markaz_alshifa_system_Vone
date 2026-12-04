// أخطاء HTTP موحدة: كل خطأ برمز ثابت ورسالة عربية (§6).
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "BAD_REQUEST" | "NOT_FOUND" | "INTERNAL";

export class ApiError extends HTTPException {
  constructor(status: ContentfulStatusCode, readonly code: ErrorCode, message: string) {
    super(status, { message });
  }
}

export const unauthenticated = () => new ApiError(401, "UNAUTHENTICATED", "انتهت الجلسة أو لم تسجّل الدخول. سجّل الدخول من جديد.");
export const forbidden = () => new ApiError(403, "FORBIDDEN", "ليست لديك صلاحية لهذا الإجراء.");
export const badRequest = (message: string) => new ApiError(400, "BAD_REQUEST", message);
