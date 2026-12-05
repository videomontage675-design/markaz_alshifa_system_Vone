// محرك المزامنة (ADR-0003): بيانات الجهاز، وطابور الرفع، وإرساله وحده عند عودة الاتصال دون تكرار.
//   - كل رفع أمرٌ كامل بمفتاح عدم تكرار؛ يُحفظ في الطابور أولاً ثم يُرسل.
//   - الإرسال بالترتيب، وأمر واحد في كل مرة. والأمر الأحدث للأسبوع نفسه يحل محل الأقدم الذي لم يُرسل.
//   - رفض الخادم (خطأ تحقق أو قفل) يبقى ظاهراً للمشرف ولا يُعاد إرساله، فيصحّح ويرفع من جديد.
import { useSyncExternalStore } from "react";
import type { Bootstrap, StoredRecord, WeekCommand, WeekResult } from "@alshifa/domain";
import { api, ApiFailure, Offline, setToken } from "./api";
import { deleteDraft, loadBootstrap, loadOutbox, saveBootstrap, saveOutbox, type OutboxItem, type Session } from "./store";

export interface SyncState {
  data: Bootstrap | null;
  outbox: OutboxItem[];
  online: boolean;
  flushing: boolean;
  /** الجلسة انتهت: يلزم الدخول من جديد، وكل ما في الجهاز باقٍ */
  authExpired: boolean;
}

let state: SyncState = { data: null, outbox: [], online: navigator.onLine, flushing: false, authExpired: false };
let userId: number | undefined;
const listeners = new Set<() => void>();
const emit = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const useSync = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
export const getSync = () => state;

const RECORDS_PER_STUDENT = 4;

/** دمج نتيجة الرفع في بيانات الجهاز فوراً، دون انتظار تحديث كامل. */
function merge(data: Bootstrap, r: WeekResult): Bootstrap {
  const { circleId, weekStart } = r.submission;
  const ids = new Set(r.records.map((x) => x.studentId));
  const records: StoredRecord[] = [
    ...data.records.filter((x) => !(ids.has(x.studentId) && x.weekStart === weekStart)),
    ...r.records,
  ].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const count = new Map<number, number>();
  return {
    ...data,
    submissions: [r.submission, ...data.submissions.filter((s) => !(s.circleId === circleId && s.weekStart === weekStart))],
    records: records.filter((x) => {
      const n = (count.get(x.studentId) ?? 0) + 1;
      count.set(x.studentId, n);
      return n <= RECORDS_PER_STUDENT;
    }),
  };
}

export async function start(session: Session) {
  userId = session.user.id;
  setToken(session.token);
  const [data, outbox] = await Promise.all([loadBootstrap(), loadOutbox()]);
  emit({ data: data ?? null, outbox, authExpired: false });
  void refresh().then(flush);
}

export function stop() {
  userId = undefined;
  setToken(undefined);
  emit({ data: null, authExpired: false });
}

export async function refresh(): Promise<void> {
  try {
    const b = await api<Bootstrap>("/sync/bootstrap");
    await saveBootstrap(b);
    emit({ data: b, online: true });
  } catch (e) {
    handle(e);
  }
}

function handle(e: unknown) {
  if (e instanceof Offline) emit({ online: false });
  else if (e instanceof ApiFailure && e.status === 401) emit({ authExpired: true });
}

/** يضع الأسبوع في الطابور (محفوظاً على الجهاز) ثم يحاول إرساله. */
export async function enqueue(cmd: WeekCommand): Promise<void> {
  const outbox = (await loadOutbox()).filter((i) => !(i.cmd.circleId === cmd.circleId && i.cmd.weekStart === cmd.weekStart));
  outbox.push({ cmd, queuedAt: new Date().toISOString(), userId });
  await saveOutbox(outbox);
  emit({ outbox });
  await flush();
}

let flushing: Promise<void> | null = null;

export function flush(): Promise<void> {
  flushing ??= doFlush().finally(() => { flushing = null; emit({ flushing: false }); });
  return flushing;
}

async function doFlush() {
  emit({ flushing: true });
  let sent = 0;
  for (;;) {
    const outbox = await loadOutbox();
    const next = outbox.find((i) => !i.failed && (!i.userId || i.userId === userId));
    if (!next) break;
    try {
      const r = await api<WeekResult>("/weeks", { method: "PUT", body: next.cmd });
      const rest = (await loadOutbox()).filter((i) => i.cmd.idempotencyKey !== next.cmd.idempotencyKey);
      await saveOutbox(rest);
      await deleteDraft(next.cmd.circleId, next.cmd.weekStart);
      const data = state.data ? merge(state.data, r) : state.data;
      if (data) await saveBootstrap(data);
      emit({ outbox: rest, data, online: true });
      sent++;
    } catch (e) {
      if (e instanceof ApiFailure && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429) {
        const updated = (await loadOutbox()).map((i) =>
          i.cmd.idempotencyKey === next.cmd.idempotencyKey ? { ...i, failed: { message: e.message, details: e.details } } : i);
        await saveOutbox(updated);
        emit({ outbox: updated });
        continue;
      }
      handle(e);
      break; // دون اتصال أو خطأ مؤقت: نعيد المحاولة لاحقاً
    }
  }
  // بعد الرفع: حالة الطلاب (المنقطع) والإشعارات تغيرت في الخادم
  if (sent) await refresh();
}

/** حذف أمر مرفوض بعد أن يقرأ المشرف السبب (المسودة باقية للتصحيح). */
export async function dismissFailed(key: string) {
  const outbox = (await loadOutbox()).filter((i) => i.cmd.idempotencyKey !== key);
  await saveOutbox(outbox);
  emit({ outbox });
}

export function setOnline(online: boolean) {
  emit({ online });
  if (online) void refresh().then(flush);
}

/** محاولة دورية ما دام في الطابور شيء (الخادم المجاني قد يكون نائماً فيستيقظ بعد دقيقة). */
setInterval(() => {
  if (userId && state.outbox.some((i) => !i.failed)) void flush();
}, 30_000);

export function updateData(fn: (b: Bootstrap) => Bootstrap) {
  if (!state.data) return;
  const data = fn(state.data);
  void saveBootstrap(data);
  emit({ data });
}
