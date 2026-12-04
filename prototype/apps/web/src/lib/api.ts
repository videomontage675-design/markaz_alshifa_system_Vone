// العميل يتصل بخادم التطبيق فقط، لا بـ Supabase (ن-1).
import type { Role } from "@alshifa/domain";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:8787";

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  branchIds: number[] | null;
}

export interface Bootstrap {
  syncedAt: string;
  branches: { id: number; name: string; status: string }[];
  teachers: { id: number; fullName: string; branchId: number }[];
  circles: { id: number; branchId: number; teacherId: number; name: string; gender: "male" | "female"; meetingDays: number; status: string }[];
  students: { id: number; fullName: string; circleId: number; status: import("@alshifa/domain").StudentStatus; notebookOrder: number }[];
  grades: { code: string; label: string }[];
  settings: Record<string, unknown>;
}

export class ApiFailure extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

/** لا اتصال بالخادم إطلاقاً (لا شبكة، أو الخادم نائم ولم يستيقظ بعد). */
export class Offline extends Error {
  constructor() {
    super("لا يوجد اتصال بالخادم الآن. عملك محفوظ على الجهاز.");
  }
}

export async function api<T>(path: string, opts: { token?: string; method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: {
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new Offline();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string } }).error;
    throw new ApiFailure(res.status, e?.code ?? "INTERNAL", e?.message ?? "حدث خطأ غير متوقع. أعد المحاولة.");
  }
  return data as T;
}
