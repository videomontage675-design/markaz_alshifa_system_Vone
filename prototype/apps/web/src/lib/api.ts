// العميل يتصل بخادم التطبيق فقط، لا بـ Supabase (ن-1).
import type { Role, WeekErrorDetail } from "@alshifa/domain";
export type { Bootstrap } from "@alshifa/domain";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:8787";

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  branchIds: number[] | null;
}

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: WeekErrorDetail[] = [],
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** لا اتصال بالخادم إطلاقاً (لا شبكة، أو الخادم نائم ولم يستيقظ بعد). */
export class Offline extends Error {
  constructor() {
    super("لا يوجد اتصال بالخادم الآن. عملك محفوظ على الجهاز.");
  }
}

let token: string | undefined;
export const setToken = (t: string | undefined) => { token = t; };

async function request(path: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    });
  } catch {
    throw new Offline();
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: { code: string; message: string; details?: WeekErrorDetail[] } & Record<string, unknown> };
    const e = data.error;
    const { code, message, details, ...extra } = e ?? ({} as never);
    throw new ApiFailure(res.status, code ?? "INTERNAL", message ?? "حدث خطأ غير متوقع. أعد المحاولة.", details ?? [], extra);
  }
  return res;
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await request(path, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : {},
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  return res.json() as Promise<T>;
}

/** رفع ملف Excel مع حقول إضافية. */
export async function uploadFile<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await request(path, { method: "POST", body: form });
  return res.json() as Promise<T>;
}

/** تنزيل ملف (Excel) بالاسم الذي يقترحه الخادم. */
export async function download(path: string): Promise<void> {
  const res = await request(path, { method: "GET" });
  const cd = res.headers.get("Content-Disposition") ?? "";
  const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
  const name = m ? decodeURIComponent(m[1]!) : "export.xlsx";
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** رسالة عربية لأي خطأ. */
export const errorText = (e: unknown) =>
  e instanceof ApiFailure || e instanceof Offline ? e.message : "حدث خطأ غير متوقع. أعد المحاولة.";
