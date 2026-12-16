import { describe, expect, it } from "vitest";
import type { Bootstrap, CircleDTO, SubmissionDTO } from "@alshifa/domain";
import { isFinalRejection, sheetState, tasksOf } from "./tasks";
import type { OutboxItem } from "./store";

const WEEK = "2026-12-05", PAST = "2026-11-28";
const circle = (id: number): CircleDTO => ({ id, branchId: 1, teacherId: 1, name: `حلقة ${id}`, gender: "male", meetingDays: 4, status: "active" });
const sub = (circleId: number, weekStart: string, patch: Partial<SubmissionDTO> = {}): SubmissionDTO => ({
  circleId, weekStart, meetingDays: 4, submittedAt: "", submittedBy: "", revision: 1, locked: true, editRequest: null, attendanceRate: 1, ...patch,
});
const data = (submissions: SubmissionDTO[], liveFrom: string | null = "2026-10-03") =>
  ({ branches: [{ id: 1, name: "عناقب", status: "active", liveFrom, officialAt: null }], circles: [1, 2, 3].map(circle), submissions }) as Bootstrap;
const queued = (circleId: number, weekStart: string, failed?: OutboxItem["failed"]): OutboxItem =>
  ({ cmd: { idempotencyKey: `${circleId}`, circleId, weekStart, meetingDays: 4, records: [] }, queuedAt: "", failed });
const request = (status: "pending" | "allowed" | "denied") => ({ id: 1, status, fields: ["hifz" as const] });

describe("حال الكشف", () => {
  it("المرفوع مقفل، والمنتظر للإرسال للعرض فقط، والمرفوض يُصحَّح", () => {
    const d = data([sub(1, WEEK), sub(2, WEEK, { editRequest: request("pending") }), sub(3, WEEK, { locked: false, editRequest: request("allowed") })]);
    expect([1, 2, 3].map((id) => sheetState(d, [], id, WEEK))).toEqual(["done", "asked", "reopened"]);
    expect(sheetState(data([]), [queued(1, WEEK)], 1, WEEK)).toBe("queued");
    expect(sheetState(data([]), [queued(1, WEEK, { message: "", details: [] })], 1, WEEK)).toBe("fix");
    expect(sheetState(data([sub(1, WEEK, { editRequest: request("denied") })]), [], 1, WEEK)).toBe("done");
  });
  it("الكشف المقفل في الخادم لا يُصحَّح من هنا", () => {
    expect(isFinalRejection(queued(1, WEEK, { message: "", details: [], reason: "WEEK_LOCKED" }))).toBe(true);
    expect(isFinalRejection(queued(1, WEEK, { message: "", details: [], reason: "WEEK_STUDENTS_MISMATCH" }))).toBe(false);
  });
});

describe("ما ينتظر المشرف", () => {
  it("المرفوض، ثم المسموح بتعديله ولو من أسبوع سابق، ثم ما بدأه، ثم الباقي", () => {
    const d = data([sub(2, PAST, { locked: false, editRequest: request("allowed") }), sub(2, WEEK)]);
    const l = tasksOf(d, [queued(3, PAST, { message: "", details: [] })], WEEK, (id) => id === 3);
    expect(l.map((t) => [t.circle.id, t.week, t.state])).toEqual([[3, PAST, "fix"], [2, PAST, "reopened"], [3, WEEK, "todo"], [1, WEEK, "todo"]]);
  });
  it("كشوف شهر أعادته المديرة لا تملأ القائمة: مدخلها تقرير الشهر وملاحظته", () => {
    expect(tasksOf(data([sub(1, PAST, { locked: false }), sub(1, WEEK), sub(2, WEEK), sub(3, WEEK)]), [], WEEK)).toEqual([]);
  });
});

describe("R27: الفرع قبل بدايته في النظام", () => {
  it("لا كشف مطلوب قبل يوم البداية، ولا لفرع بلا موعد", () => {
    expect(tasksOf(data([], "2026-12-12"), [], WEEK)).toEqual([]);
    expect(tasksOf(data([], null), [], WEEK)).toEqual([]);
    expect(tasksOf(data([], WEEK), [], WEEK)).toHaveLength(3);
  });
});
