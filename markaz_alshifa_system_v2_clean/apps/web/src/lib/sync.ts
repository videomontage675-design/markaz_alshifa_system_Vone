// محرك المزامنة (ADR-0003): بيانات الجهاز، وطابور الرفع، وإرساله وحده عند عودة الاتصال دون تكرار.
//   - كل رفع أمرٌ كامل بمفتاح عدم تكرار؛ يُحفظ في الطابور أولاً ثم يُرسل.
//   - الإرسال بالترتيب، وأمر واحد في كل مرة. وما دخل الطابور صار للعرض فقط (R16)، فقد يكون وصل الخادم.
//   - رفض الخادم (خطأ تحقق أو قفل) يبقى ظاهراً للمشرف ولا يُعاد إرساله، فيصحّح ويرفع من جديد.
import { useSyncExternalStore } from "react";
import type { Bootstrap, SubmissionDTO, WeekCommand, WeekResult } from "@alshifa/domain";
import { api, ApiFailure, setReachListener, setToken } from "./api";
import { changeOutbox, deleteDraft, loadBootstrap, loadOutbox, saveBootstrap, type OutboxItem, type Session } from "./store";

export interface SyncState {
  data: Bootstrap | null;
  /** ما ينتظر الإرسال أو رُفض، لهذا المستخدم وحده */
  outbox: OutboxItem[];
  online: boolean;
  flushing: boolean;
  /** طلب المستخدم التحديث بنفسه، ولم يكتمل */
  renewing: boolean;
  /** يزيد كلما جُدّدت البيانات والتطبيق مفتوح، فتعيد الصفحات المفتوحة قراءة ما يخصها (useFetch) */
  pulse: number;
  /** الجلسة انتهت: يلزم الدخول من جديد، وكل ما في الجهاز باقٍ */
  authExpired: boolean;
}

let state: SyncState = { data: null, outbox: [], online: navigator.onLine, flushing: false, renewing: false, pulse: 0, authExpired: false };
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
const showOutbox = (items: OutboxItem[]) => emit({ outbox: items.filter(isMine) });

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
  const [data, outbox] = await Promise.all([loadBootstrap(), loadOutbox()]);
  emit({ data: data ?? null, authExpired: false });
  showOutbox(outbox);
  void refresh().then(flush);
}

export function stop() {
  userId = undefined;
  version++;
  setToken(undefined);
  emit({ data: null, outbox: [], authExpired: false });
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

/** يضع الأسبوع في الطابور (محفوظاً على الجهاز) ثم يحاول إرساله. */
export async function enqueue(cmd: WeekCommand): Promise<void> {
  showOutbox(await changeOutbox((items) => [
    ...items.filter((i) => !(isMine(i) && i.cmd.circleId === cmd.circleId && i.cmd.weekStart === cmd.weekStart)),
    { cmd, queuedAt: new Date().toISOString(), userId },
  ]));
  void flush();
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
/** عاد الاتصال، أو عاد المستخدم إلى التطبيق، أو مضت دقائق: نجرّب الخادم، وهو يخبرنا بالحال. */
export function reconnect(): Promise<void> {
  if (!userId || state.authExpired) return Promise.resolve();
  renewal ??= refresh()
    .then((ok) => { if (ok) emit({ pulse: state.pulse + 1 }); void flush(); })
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
const RENEW_MS = 5 * 60_000;
const entering = () => /^#\/?week\//.test(location.hash);

/** محاولة دورية ما دام الخادم غير متاح أو في الطابور شيء (الخادم المجاني قد يكون نائماً فيستيقظ بعد دقيقة). */
let probing = false;
setInterval(() => {
  if (!userId || state.authExpired || probing) return;
  if (!state.online) { probing = true; void refresh().then((ok) => { probing = false; if (ok) void flush(); }); }
  else if (state.outbox.some((i) => !i.failed)) void flush();
  else if (!document.hidden && !entering() && Date.now() - triedAt >= RENEW_MS) void reconnect();
}, 30_000);

// العودة إلى التطبيق بعد غياب: قد تكون المديرة ردّت على طلب، أو رفع مشرف آخر
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !state.data) return;
  if (Date.now() - triedAt > 60_000) void reconnect();
});

export function updateData(fn: (b: Bootstrap) => Bootstrap) {
  version++;
  if (!state.data) return;
  const data = fn(state.data);
  void saveBootstrap(data);
  emit({ data });
}

export const applySubmission = (s: SubmissionDTO) => updateData((b) => withSubmission(b, s));
