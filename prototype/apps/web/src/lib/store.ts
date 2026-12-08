// التخزين المحلي الدائم على الجهاز (ADR-0002): IndexedDB، مع طلب «التخزين الدائم» من المتصفح.
// ما يُحفظ هنا يبقى إن انقطع الاتصال أو الكهرباء أو أُغلق التطبيق (ق-05، §6: «حفظ تلقائي للمسودة»).
import { createStore, del, get, keys, set, update } from "idb-keyval";
import type { Bootstrap, WeekCommand, WeekErrorDetail } from "@alshifa/domain";
import type { DraftEntry } from "./entry";
import type { User } from "./api";

const db = createStore("alshifa", "kv");
const K = { session: "session", bootstrap: "bootstrap", outbox: "outbox" } as const;

export interface Session {
  token: string;
  user: User;
}

export const loadSession = () => get<Session>(K.session, db);
export const saveSession = (s: Session) => set(K.session, s, db);
export const loadBootstrap = async () => upgrade(await get<Bootstrap>(K.bootstrap, db));
export const saveBootstrap = (b: Bootstrap) => set(K.bootstrap, b, db);

/** بيانات حفظتها نسخة سابقة من التطبيق (قبل R16): تصلح للعمل دون اتصال حتى أول تحديث. */
function upgrade(b: Bootstrap | undefined): Bootstrap | undefined {
  if (!b?.submissions.some((s) => s.editRequest === undefined)) return b;
  const circleOf = new Map(b.students.map((s) => [s.id, s.circleId]));
  return {
    ...b,
    submissions: b.submissions.map((s) => ({ ...s, locked: true, editRequest: null })),
    records: b.records.map((r) => ({ ...r, circleId: circleOf.get(r.studentId) ?? 0 })),
  };
}

// ─── المسودات: كل أسبوع حلقة مسودة واحدة ─────────────────────────
export interface Draft {
  circleId: number;
  weekStart: string;
  /** نسخة الكشف المرفوع التي بُنيت عليها، و0 لما لم يُرفع. إن تغيّرت النسخة أُهملت المسودة */
  revision: number;
  /** ما غيّره المشرف فقط. وغيره يُحسب من المتوقع أو من الكشف المرفوع */
  entries: Record<number, DraftEntry>;
  /** البطاقات المحفوظة (✓) */
  done: Record<number, boolean>;
}
const draftKey = (circleId: number, week: string) => `draft:${circleId}:${week}`;
export async function loadDraft(circleId: number, week: string): Promise<Draft | undefined> {
  const d = await get<Draft & { touched?: number[] }>(draftKey(circleId, week), db);
  if (!d?.touched) return d;
  // مسودة من نسخة سابقة: يبقى ما عدّله المشرف بيده، ويؤكده من جديد
  const entries = Object.fromEntries(Object.entries(d.entries).filter(([id]) => d.touched!.includes(Number(id))));
  return { circleId, weekStart: week, revision: 0, entries, done: {} };
}
export const saveDraft = (d: Draft) => set(draftKey(d.circleId, d.weekStart), d, db);
export const deleteDraft = (circleId: number, week: string) => del(draftKey(circleId, week), db);
export async function draftKeys(): Promise<string[]> {
  return (await keys(db)).map(String).filter((k) => k.startsWith("draft:"));
}

// ─── طابور الإرسال (ADR-0003) ────────────────────────────────────
export interface OutboxItem {
  cmd: WeekCommand;
  queuedAt: string;
  /** صاحب الأمر: لا يُرسل بجلسة مستخدم آخر على الجهاز نفسه */
  userId?: number;
  /** رفضه الخادم: يبقى ظاهراً حتى يصحّح المشرف الأسبوع ويعيد رفعه */
  failed?: { message: string; details: WeekErrorDetail[]; reason?: string };
}
export const loadOutbox = async () => (await get<OutboxItem[]>(K.outbox, db)) ?? [];
/** تعديل الطابور في خطوة واحدة، فلا يمحو أمرٌ أمراً وصل معه. */
export async function changeOutbox(fn: (items: OutboxItem[]) => OutboxItem[]): Promise<OutboxItem[]> {
  let next: OutboxItem[] = [];
  await update<OutboxItem[]>(K.outbox, (old) => (next = fn(old ?? [])), db);
  return next;
}

// ─── نسخ مخبأة للقراءة دون اتصال (ق-08) ───────────────────────────
export const loadCached = <T>(key: string) => get<{ at: string; value: T }>(`cache:${key}`, db);
export const saveCached = <T>(key: string, value: T) => set(`cache:${key}`, { at: new Date().toISOString(), value }, db);

/** الخروج: لا يمس الطابور ولا المسودات إن بقي فيها ما لم يُرسل (لا شيء يضيع). */
export async function clearSession() {
  await Promise.all([del(K.session, db), del(K.bootstrap, db)]);
  for (const k of await keys(db)) if (String(k).startsWith("cache:")) await del(k, db);
}

/** يطلب من المتصفح ألا يمسح البيانات عند امتلاء الجهاز (خطر ADR-0002 الرئيسي). */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
