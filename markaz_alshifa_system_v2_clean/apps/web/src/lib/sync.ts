// محرك المزامنة (ADR-0003): بيانات الجهاز، وطابور الرفع، وإرساله وحده عند عودة الاتصال دون تكرار.
//   - كل رفع أمرٌ كامل بمفتاح عدم تكرار؛ يُحفظ في الطابور أولاً ثم يُرسل.
//   - الإرسال بالترتيب، وأمر واحد في كل مرة. وما دخل الطابور صار للعرض فقط (R16)، فقد يكون وصل الخادم.
//   - رفض الخادم (خطأ تحقق أو قفل) يبقى ظاهراً للمشرف ولا يُعاد إرساله، فيصحّح ويرفع من جديد.
import { useSyncExternalStore } from "react";
import type { Bootstrap, SubmissionDTO, WeekCommand, WeekResult } from "@alshifa/domain";
import { api, ApiFailure, setReachListener, setToken } from "./api";
import {
  changeDailyOutbox, changeOutbox, deleteDraft, loadBootstrap, loadDailyEntry, loadDailyOutbox, loadOutbox, saveBootstrap,
  saveDailyEntry, type DailyCommand, type DailyOutboxItem, type DailySyncStatus, type OutboxItem, type Session,
} from "./store";

export interface SyncState {
  data: Bootstrap | null;
  /** ما ينتظر الإرسال أو رُفض، لهذا المستخدم وحده */
  outbox: OutboxItem[];
  dailyOutbox: DailyOutboxItem[];
  online: boolean;
  flushing: boolean;
  dailyFlushing: boolean;
  /** طلب المستخدم التحديث بنفسه، ولم يكتمل */
  renewing: boolean;
  /** يزيد كلما جُدّدت البيانات والتطبيق مفتوح، فتعيد الصفحات المفتوحة قراءة ما يخصها (useFetch) */
  pulse: number;
  /** الجلسة انتهت: يلزم الدخول من جديد، وكل ما في الجهاز باقٍ */
  authExpired: boolean;
}

let state: SyncState = {
  data: null, outbox: [], dailyOutbox: [], online: navigator.onLine, flushing: false, dailyFlushing: false,
  renewing: false, pulse: 0, authExpired: false,
};
let userId: number | undefined;
/** يزيد مع كل تغيير محلي للبيانات: تحديثٌ بدأ قبل التغيير لا يمحوه */
let version = 0;
const listeners = new Set<() => void>();
const emit = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const useSync = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

const isMine = (i: OutboxItem) => !i.userId || i.userId === userId;
const isMineDaily = (i: DailyOutboxItem) => !i.userId || i.userId === userId;
const showOutbox = (items: OutboxItem[]) => emit({ outbox: items.filter(isMine) });
const showDailyOutbox = (items: DailyOutboxItem[]) => emit({ dailyOutbox: items.filter(isMineDaily) });

setReachListener((status) => {
  const online = status !== null;
  if (state.online !== online) emit({ online });
  if (status === 401 && userId && !state.authExpired) emit({ authExpired: true });
});

const withSubmission = (data: Bootstrap, s: SubmissionDTO): Bootstrap => ({
  ...data,
  submissions: [s, ...data.submissions.filter((x) => !(x.circleId === s.circleId && x.weekStart === s.weekStart))],
});

/** دمج نتيجة الرفع في بيانات الجهاز فوراً، دون انتظار تحديث كامل. */
function merge(data: Bootstrap, r: WeekResult): Bootstrap {
  const ids = new Set(r.records.map((x) => x.studentId));
  return {
    ...withSubmission(data, r.submission),
    records: [...data.records.filter((x) => !(ids.has(x.studentId) && x.weekStart === r.submission.weekStart)), ...r.records]
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
  };
}

export async function start(session: Session) {
  userId = session.user.id;
  version++;
  setToken(session.token);
  const [data, outbox, dailyOutbox] = await Promise.all([loadBootstrap(), loadOutbox(), loadDailyOutbox()]);
  emit({ data: data ?? null, authExpired: false });
  showOutbox(outbox);
  showDailyOutbox(dailyOutbox);
  void refresh().then(async () => { await Promise.all([flush(), flushDaily()]); });
}

export function stop() {
  userId = undefined;
  version++;
  setToken(undefined);
  emit({ data: null, outbox: [], dailyOutbox: [], authExpired: false });
}

/** آخر محاولة تحديث بساعة الجهاز: ساعته قد تخالف ساعة الخادم في syncedAt */
let triedAt = 0;

/** يجلب بيانات الجهاز كلها من جديد. يعيد false إن تعذّر. */
export async function refresh(): Promise<boolean> {
  const uid = userId;
  if (!uid) return false;
  triedAt = Date.now();
  try {
    for (;;) {
      const at = version;
      const b = await api<Bootstrap>("/sync/bootstrap");
      if (uid !== userId) return false;
      if (at !== version) continue;
      emit({ data: b });
      await saveBootstrap(b);
      return true;
    }
  } catch {
    return false; // حال الاتصال والجلسة يبلّغها setReachListener
  }
}

/** الإشعارات تتحقق حتى أثناء تعديل كشف الأسبوع، من دون استبدال كشوف الإدخال ببيانات الخادم. */
export async function refreshNotifications(): Promise<boolean> {
  const uid = userId;
  if (!uid || state.authExpired) return false;
  triedAt = Date.now();
  try {
    const box = await api<{ items: { readAt: string | null }[] }>("/notifications");
    if (uid !== userId) return false;
    const unreadNotifications = box.items.filter((item) => !item.readAt).length;
    if (state.data?.unreadNotifications !== unreadNotifications) {
      emit({
        data: state.data ? { ...state.data, unreadNotifications } : state.data,
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** يضع الأسبوع في الطابور (محفوظاً على الجهاز) ثم يحاول إرساله. */
export async function enqueue(cmd: WeekCommand): Promise<void> {
  showOutbox(await changeOutbox((items) => [
    ...items.filter((i) => !(isMine(i) && i.cmd.circleId === cmd.circleId && i.cmd.weekStart === cmd.weekStart)),
    { cmd, queuedAt: new Date().toISOString(), userId },
  ]));
  void flush();
}

export async function enqueueDaily(command: DailyCommand): Promise<void> {
  const payload = command.payload;
  showDailyOutbox(await changeDailyOutbox((items) => [
    ...items.filter((item) => {
      if (!isMineDaily(item) || item.command.kind !== command.kind) return true;
      if (command.kind === "attendance" && item.command.kind === "attendance") {
        const old = item.command.payload;
        return old.studentId !== payload.studentId || old.circleId !== payload.circleId || old.date !== payload.date;
      }
      if (command.kind === "recitation" && item.command.kind === "recitation") {
        return item.command.payload.id !== command.payload.id;
      }
      return true;
    }),
    { command, queuedAt: new Date().toISOString(), userId },
  ]));
  void flushDaily();
}

async function setDailyStatus(
  item: DailyOutboxItem,
  status: DailySyncStatus,
  error?: string,
) {
  const command = item.command;
  const { circleId, date, studentId } = command.payload;
  const entry = await loadDailyEntry(circleId, date);
  const student = entry?.entries[studentId];
  if (!entry || !student) return;
  if (command.kind === "attendance") {
    if (student.attendanceCommandKey !== command.payload.idempotencyKey) return;
    entry.entries[studentId] = { ...student, attendanceStatus: status, attendanceError: error };
  } else if (command.kind === "recitation") {
    const recitation = student.recitations.find((record) => record.id === command.payload.id);
    if (!recitation || recitation.commandKey !== command.payload.idempotencyKey) return;
    entry.entries[studentId] = {
      ...student,
      recitations: student.recitations.map((record) => record.id === recitation.id
        ? { ...record, syncStatus: status, syncError: error }
        : record),
    };
  }
  await saveDailyEntry(entry);
  emit({ dailyOutbox: [...state.dailyOutbox] });
}

let dailyFlushing: Promise<void> | null = null;
let dailyAgain = false;
export function flushDaily(): Promise<void> {
  if (dailyFlushing) { dailyAgain = true; return dailyFlushing; }
  dailyFlushing = doFlushDaily().finally(() => {
    dailyFlushing = null;
    emit({ dailyFlushing: false });
    if (dailyAgain) { dailyAgain = false; void flushDaily(); }
  });
  return dailyFlushing;
}

async function doFlushDaily() {
  const uid = userId;
  if (!uid || state.authExpired || !state.online) return;
  const tried = new Set<string>();
  for (;;) {
    const item = (await loadDailyOutbox()).find((x) =>
      !x.failed && isMineDaily(x) && !tried.has(x.command.payload.idempotencyKey));
    if (!item || uid !== userId || state.authExpired) break;
    const command = item.command;
    const key = command.payload.idempotencyKey;
    tried.add(key);
    await setDailyStatus(item, "sending");
    emit({ dailyFlushing: true });
    try {
      const path = command.kind === "attendance" ? "/daily/attendance" : "/daily/recitations";
      await api(path, { method: "PUT", body: command.payload });
      showDailyOutbox(await changeDailyOutbox((items) => items.filter((x) => x.command.payload.idempotencyKey !== key)));
      await setDailyStatus(item, "uploaded");
    } catch (e) {
      if (isRejection(e)) {
        await setDailyStatus(item, "rejected", e.message);
        showDailyOutbox(await changeDailyOutbox((items) =>
          items.map((x) => x.command.payload.idempotencyKey === key ? { ...x, failed: e.message } : x)));
        continue;
      }
      await setDailyStatus(item, "queued");
      if (e instanceof ApiFailure && e.status >= 500) continue;
      break;
    }
  }
}

let flushing: Promise<void> | null = null;
let again = false;

export function flush(): Promise<void> {
  if (flushing) { again = true; return flushing; }
  flushing = doFlush().finally(() => {
    flushing = null;
    emit({ flushing: false });
    if (again) { again = false; void flush(); }
  });
  return flushing;
}

/** رفض نهائي: لا ينفع تكرار الإرسال. وغيره (خطأ مؤقت في الخادم) يُعاد لاحقاً. */
const isRejection = (e: unknown): e is ApiFailure =>
  e instanceof ApiFailure && e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);

async function doFlush() {
  const uid = userId;
  const tried = new Set<string>();
  let settled = false;
  for (;;) {
    const next = (await loadOutbox()).find((i) => !i.failed && isMine(i) && !tried.has(i.cmd.idempotencyKey));
    if (!next || !uid || uid !== userId) break;
    if (!state.flushing) emit({ flushing: true });
    const key = next.cmd.idempotencyKey;
    tried.add(key);
    try {
      const r = await api<WeekResult>("/weeks", { method: "PUT", body: next.cmd });
      const rest = await changeOutbox((items) => items.filter((i) => i.cmd.idempotencyKey !== key));
      await deleteDraft(next.cmd.circleId, next.cmd.weekStart);
      if (uid !== userId) break;
      updateData((b) => merge(b, r));
      showOutbox(rest);
      settled = true;
    } catch (e) {
      if (isRejection(e)) {
        const failed = { message: e.message, details: e.details, reason: e.extra.reason as string | undefined };
        showOutbox(await changeOutbox((items) => items.map((i) => (i.cmd.idempotencyKey === key ? { ...i, failed } : i))));
        settled = true;
        continue;
      }
      if (e instanceof ApiFailure && e.status >= 500) continue; // لا يحبس كشفٌ متعثر ما بعده
      break; // دون اتصال أو انتهت الجلسة: نعيد المحاولة لاحقاً
    }
  }
  // حالة الطلاب والإشعارات تغيرت في الخادم بالرفع. والرفض سببه غالباً بيانات قديمة على الجهاز
  if (settled) await refresh();
}

/** حذف أمر مرفوض بعد أن يقرأ المشرف السبب. dropDraft: الكشف مقفل في الخادم، فلا معنى لمسودته. */
export async function dismissFailed(cmd: WeekCommand, dropDraft = false) {
  if (dropDraft) await deleteDraft(cmd.circleId, cmd.weekStart);
  showOutbox(await changeOutbox((items) => items.filter((i) => i.cmd.idempotencyKey !== cmd.idempotencyKey)));
}

let renewal: Promise<void> | null = null;
/** عاد الاتصال، أو عاد المستخدم إلى التطبيق، أو حان موعد المزامنة الدورية. */
export function reconnect(): Promise<void> {
  if (!userId || state.authExpired) return Promise.resolve();
  renewal ??= refresh()
    .then((ok) => {
      if (ok) emit({ pulse: state.pulse + 1 });
      void flush();
      void flushDaily();
    })
    .finally(() => { renewal = null; });
  return renewal;
}
/** ضغط المستخدم «محدّث…»: التحديث نفسه، ويرى أنه جارٍ. */
export function renewNow() {
  if (state.renewing) return;
  emit({ renewing: true });
  // نصف ثانية على الأقل: على الاتصال السريع يرى أن ضغطته وصلت
  void Promise.all([reconnect(), new Promise((r) => setTimeout(r, 500))]).finally(() => emit({ renewing: false }));
}
export const wentOffline = () => emit({ online: false });

/** تحديث دوري والشاشة مفتوحة: يظهر ما رفعه غيره دون خروج ودخول. ولا يكون أثناء إدخال الأسبوع، فلا يتغير الكشف تحت يد المشرف. */
const SYNC_POLL_MS = 15_000;
const RENEW_MS = SYNC_POLL_MS;
const entering = () => /^#\/?week\//.test(location.hash);

/** مزامنة تلقائية سريعة في التبويبات النشطة، مع تجنب تحديث الكشف أثناء إدخاله. */
let probing = false;
setInterval(() => {
  if (!userId || state.authExpired || probing) return;
  if (!state.online) { probing = true; void refresh().then((ok) => { probing = false; if (ok) void flush(); }); }
  else if (state.outbox.some((i) => !i.failed) || state.dailyOutbox.some((i) => !i.failed)) {
    void flush();
    void flushDaily();
  }
  else if (!document.hidden && Date.now() - triedAt >= RENEW_MS) {
    void (entering() ? refreshNotifications() : reconnect());
  }
}, SYNC_POLL_MS);

// العودة إلى التطبيق بعد غياب: قد تكون المديرة ردّت على طلب، أو رفع مشرف آخر
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !state.data) return;
  void (entering() ? refreshNotifications() : reconnect());
});

export function updateData(fn: (b: Bootstrap) => Bootstrap) {
  version++;
  if (!state.data) return;
  const data = fn(state.data);
  void saveBootstrap(data);
  emit({ data });
}

export const applySubmission = (s: SubmissionDTO) => updateData((b) => withSubmission(b, s));
