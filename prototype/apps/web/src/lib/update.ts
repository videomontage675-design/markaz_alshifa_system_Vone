// تحديث التطبيق وحده (ADR-0002): يبحث عن نسخة جديدة والتطبيق مفتوح، ويطبّقها في وقت لا يقطع عمل المستخدم.
//   - البحث: عند العودة إلى التطبيق، وعند عودة الاتصال، وكل ساعة. والمتصفح وحده لا يبحث إلا عند فتح التطبيق من جديد.
//   - التطبيق يعيد فتح صفحته نفسها بالنسخة الجديدة. لا يفعلها أثناء إدخال الأسبوع، ولا ونافذة مفتوحة، ولا وفي الصفحة كتابة لم تُحفظ.
//   - ومن طال بقاؤه في ذلك يظهر له شريط «حدّث الآن».
import { useSyncExternalStore } from "react";
import { requestsInFlight } from "./api";

const CHECK_MS = 60 * 60_000;
/** لا يُعاد البحث مع كل تبديل سريع بين التطبيقات */
const CHECK_GAP_MS = 60_000;
/** هدوء الشاشة قبل إعادة فتحها: لا تتغير تحت إصبع المستخدم */
const QUIET_MS = 5_000;
/** بعدها يظهر الشريط إن لم يأتِ وقت مناسب */
const ASK_MS = 20_000;

export interface Moment {
  /** أول جزء في الرابط: week هو إدخال الأسبوع */
  page: string | undefined;
  dialogOpen: boolean;
  /** كتب المستخدم في هذه الصفحة شيئاً، أو أرسل نموذجاً، أو يختار ملفاً */
  typed: boolean;
  /** طلب لم يصل رده */
  requests: number;
  hidden: boolean;
  /** منذ آخر لمسة */
  quietMs: number;
}

export const canReload = (m: Moment) =>
  m.page !== "week" && !m.dialogOpen && !m.typed && m.requests === 0 && (m.hidden || m.quietMs >= QUIET_MS);

let ask = false;
const listeners = new Set<() => void>();
/** نسخة جديدة جاهزة، ولم يأتِ وقت مناسب لتطبيقها. */
export const useUpdateWaiting = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => ask);

let touchedAt = Date.now();
let typed = false;
let readyAt: number | null = null;
let registration: ServiceWorkerRegistration | undefined;
let checkedAt = 0;

/** يسأل عن نسخة جديدة. ما يوجد منها ينزل في الخلفية، ثم يستدعي المتصفح updateReady. */
export function checkForUpdate(now = Date.now()) {
  if (!registration || readyAt !== null || now - checkedAt < CHECK_GAP_MS) return;
  checkedAt = now;
  void registration.update().catch(() => undefined); // دون اتصال: في المرة التالية
}

export function watchUpdates(r: ServiceWorkerRegistration | undefined) {
  if (!r || registration) return;
  registration = r;
  checkedAt = Date.now(); // التسجيل نفسه بحث
  setInterval(() => checkForUpdate(), CHECK_MS);
  window.addEventListener("online", () => checkForUpdate());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkForUpdate(); });
}

function tryReload() {
  const reload = canReload({
    page: location.hash.replace(/^#\/?/, "").split("/")[0],
    dialogOpen: Boolean(document.querySelector("dialog[open]")),
    typed, requests: requestsInFlight(), hidden: document.hidden, quietMs: Date.now() - touchedAt,
  });
  if (reload) return location.reload();
  if (!ask && Date.now() - readyAt! >= ASK_MS) { ask = true; listeners.forEach((l) => l()); }
}

/** النسخة الجديدة نزلت، وتعمل من أول إعادة فتح. */
export function updateReady() {
  if (readyAt !== null) return;
  readyAt = Date.now();
  tryReload();
  setInterval(tryReload, 1000);
  document.addEventListener("visibilitychange", tryReload);
}

/** ما كُتب في الصفحة وصل غايته (الدخول): لا يؤخر التحديث. */
export const typingDone = () => { typed = false; };

/** يعرف متى يعمل المستخدم. يُستدعى مرة عند فتح التطبيق. */
export function trackUse() {
  const touch = () => { touchedAt = Date.now(); };
  for (const e of ["pointerdown", "keydown", "scroll"]) window.addEventListener(e, touch, { capture: true, passive: true });
  // والنموذج المرسل: نتيجته (كتقرير الداعمين) معروضة في الصفحة وحدها
  for (const e of ["input", "submit"]) window.addEventListener(e, () => { typed = true; }, true);
  // اختيار ملف يُخفي التطبيق على الجوال: لا يُعاد فتحه قبل أن يعود بالملف
  window.addEventListener("click", (e) => { if (e.target instanceof HTMLInputElement && e.target.type === "file") typed = true; }, true);
  window.addEventListener("hashchange", () => { touch(); typingDone(); });
}
