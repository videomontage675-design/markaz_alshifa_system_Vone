// عمل المشرف: حال كشف كل حلقة، وما الذي يعمله الآن. دوال صرفة لتُختبر وحدها.
import { liveCircles } from "./live";
import type { Bootstrap, CircleDTO } from "@alshifa/domain";
import type { OutboxItem } from "./store";

/** fix: رفضه الخادم. reopened: فُتح للتعديل. todo: لم يُرفع. queued: ينتظر الإرسال. asked: طُلب تعديله. */
export type SheetState = "fix" | "reopened" | "todo" | "queued" | "asked" | "done";

/** رفضٌ لا ينفع معه تصحيح: الكشف مقفل في الخادم. */
export const isFinalRejection = (i: OutboxItem) => i.failed?.reason === "WEEK_LOCKED" || i.failed?.reason === "WEEK_MONTH_APPROVED";

export function sheetState(data: Bootstrap, outbox: readonly OutboxItem[], circleId: number, week: string): SheetState {
  const q = outbox.find((i) => i.cmd.circleId === circleId && i.cmd.weekStart === week);
  if (q) return q.failed ? "fix" : "queued";
  const sub = data.submissions.find((s) => s.circleId === circleId && s.weekStart === week);
  if (!sub) return "todo";
  if (!sub.locked) return "reopened";
  return sub.editRequest?.status === "pending" ? "asked" : "done";
}

/** اسم الفرع لمن يشرف على أكثر من فرع: فيها حلقات بالاسم نفسه. */
export const branchOf = (data: Bootstrap, c: CircleDTO): string | null =>
  data.branches.length > 1 ? `فرع ${data.branches.find((b) => b.id === c.branchId)?.name ?? ""}` : null;

export interface Task { circle: CircleDTO; week: string; state: SheetState }

/** ما ينتظر المشرف، الأهم أولاً: ما رُفض، ثم ما سمحت المديرة بتعديله (من أي أسبوع)، ثم كشوف هذا الأسبوع. */
export function tasksOf(data: Bootstrap, outbox: readonly OutboxItem[], week: string, hasDraft: (circleId: number) => boolean = () => false): Task[] {
  const active = liveCircles(data, week);
  const find = (id: number) => data.circles.find((c) => c.id === id);
  const refs = [
    ...outbox.filter((i) => i.failed).map((i) => ({ circle: find(i.cmd.circleId), week: i.cmd.weekStart })),
    ...data.submissions.filter((s) => !s.locked && s.editRequest?.status === "allowed").map((s) => ({ circle: find(s.circleId), week: s.weekStart })),
    ...[...active].sort((a, b) => Number(hasDraft(b.id)) - Number(hasDraft(a.id))).map((circle) => ({ circle, week })),
  ];
  const seen = new Set<string>();
  return refs.flatMap(({ circle, week: w }) => {
    const key = `${circle?.id}:${w}`;
    if (!circle || seen.has(key)) return [];
    seen.add(key);
    const state = sheetState(data, outbox, circle.id, w);
    return ["fix", "reopened", "todo"].includes(state) ? [{ circle, week: w, state }] : [];
  });
}

export const nextTask = (data: Bootstrap, outbox: readonly OutboxItem[], week: string): Task | undefined => tasksOf(data, outbox, week)[0];
