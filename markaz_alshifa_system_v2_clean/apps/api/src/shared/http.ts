// طبقة HTTP المشتركة: أخطاء موحدة برمز ثابت ورسالة عربية (§6)، وقراءة المدخلات بأمان، والملفات.
// التفويض ليس هنا: هو في وحدة access (authorize)، فلا يفحص أحد «الدور» مباشرة.
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Context } from "hono";
import type { WeekErrorDetail } from "@alshifa/domain";

export type ErrorCode =
  | "UNAUTHENTICATED" | "FORBIDDEN" | "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" | "VALIDATION" | "TOO_LARGE" | "INTERNAL"
  | "TOO_MANY_REQUESTS" | "PASSWORD_CHANGE_REQUIRED";

export class ApiError extends HTTPException {
  constructor(
    status: ContentfulStatusCode,
    readonly code: ErrorCode,
    message: string,
    /** تفاصيل لكل طالب أو سطر (أخطاء التحقق) */
    readonly details?: WeekErrorDetail[],
    /** بيانات إضافية للواجهة (مثل رقم الطالب المكرر) */
    readonly extra?: Record<string, unknown>,
  ) {
    super(status, { message });
  }
}

export const unauthenticated = () => new ApiError(401, "UNAUTHENTICATED", "انتهت الجلسة أو لم تسجّل الدخول. سجّل الدخول من جديد.");
export const forbidden = () => new ApiError(403, "FORBIDDEN", "ليست لديك صلاحية لهذا الإجراء.");
export const badRequest = (message: string) => new ApiError(400, "BAD_REQUEST", message);
export const notFound = (message = "غير موجود.") => new ApiError(404, "NOT_FOUND", message);
export const conflict = (message: string, extra?: Record<string, unknown>) => new ApiError(409, "CONFLICT", message, undefined, extra);
export const invalid = (message: string, details: WeekErrorDetail[]) => new ApiError(422, "VALIDATION", message, details);

// ─── قراءة المدخلات بأمان ───────────────────────────────────────
export const int = (v: unknown, what: string, min = 0, max = 1_000_000_000): number => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) throw badRequest(`قيمة غير صحيحة: ${what}.`);
  return n;
};
export const str = (v: unknown, what: string, max = 200, min = 1): string => {
  if (typeof v !== "string") throw badRequest(`قيمة غير صحيحة: ${what}.`);
  const s = v.trim();
  if (s.length < min || s.length > max) throw badRequest(min > 0 && !s ? `أدخل ${what}.` : `${what} أطول من المسموح.`);
  return s;
};
export const optStr = (v: unknown, what: string, max = 200): string | null =>
  v === undefined || v === null || (typeof v === "string" && !v.trim()) ? null : str(v, what, max);
export const isoDate = (v: unknown, what: string): string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw badRequest(`تاريخ غير صحيح: ${what}.`);
  return v;
};
export const monthStr = (v: unknown): string => {
  if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw badRequest("الشهر غير صحيح.");
  return v;
};
export const oneOf = <T extends string>(v: unknown, values: readonly T[], what: string): T => {
  if (typeof v !== "string" || !values.includes(v as T)) throw badRequest(`قيمة غير صحيحة: ${what}.`);
  return v as T;
};

// ─── جسم الطلب والملفات (كانت داخل app.ts) ─────────────────────
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export const json = async (c: Context): Promise<Record<string, unknown>> =>
  ((await c.req.json().catch(() => null)) as Record<string, unknown> | null) ?? {};

/** ملف للتنزيل باسم عربي (RFC 5987). */
export function file(buffer: ArrayBuffer, filename: string) {
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="export.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}

export const tooLarge = () => new ApiError(413, "TOO_LARGE", "الملف أكبر من 2 ميغابايت. ارفع قالب الحلقة فقط.");

/** ملف Excel مرفوع (multipart)، بحد للحجم. */
export async function upload(c: Context): Promise<{ data: ArrayBuffer; fields: Record<string, string> }> {
  const body = await c.req.parseBody().catch(() => null);
  const f = body?.file;
  if (!(f instanceof File)) throw badRequest("اختر ملف Excel لرفعه.");
  if (f.size > MAX_UPLOAD_BYTES) throw tooLarge();
  const fields = Object.fromEntries(Object.entries(body ?? {}).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  return { data: await f.arrayBuffer(), fields };
}
