import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "./store";

const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  loadBootstrap: vi.fn(),
  loadOutbox: vi.fn(),
  saveBootstrap: vi.fn(),
  changeOutbox: vi.fn(),
  changeDailyOutbox: vi.fn(),
  loadDailyOutbox: vi.fn(),
  loadDailyEntry: vi.fn(),
  saveDailyEntry: vi.fn(),
  dailyItems: [] as { command: { payload: { idempotencyKey: string } }; failed?: string }[],
  deleteDraft: vi.fn(),
  setReachListener: vi.fn(),
  setToken: vi.fn(),
}));

vi.mock("./api", () => ({
  api: mocks.api,
  ApiFailure: class ApiFailure extends Error {
    constructor(readonly status = 400, readonly code = "VALIDATION", message = "رفض الخادم") { super(message); }
  },
  setReachListener: mocks.setReachListener,
  setToken: mocks.setToken,
}));

vi.mock("./store", () => ({
  changeOutbox: mocks.changeOutbox,
  changeDailyOutbox: mocks.changeDailyOutbox,
  loadDailyOutbox: mocks.loadDailyOutbox,
  loadDailyEntry: mocks.loadDailyEntry,
  saveDailyEntry: mocks.saveDailyEntry,
  deleteDraft: mocks.deleteDraft,
  loadBootstrap: mocks.loadBootstrap,
  loadOutbox: mocks.loadOutbox,
  saveBootstrap: mocks.saveBootstrap,
}));

const session: Session = {
  token: "session-token",
  user: {
    id: 1,
    username: "admin",
    displayName: "المسؤول",
    role: "admin",
    roleLabel: "مسؤول النظام",
    workspace: "admin",
    permissions: [],
    branchIds: null,
  },
};

describe("المزامنة التلقائية", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("document", { hidden: false, addEventListener: vi.fn() });
    vi.stubGlobal("location", { hash: "" });
    mocks.api.mockResolvedValue({});
    mocks.loadBootstrap.mockResolvedValue(undefined);
    mocks.loadOutbox.mockResolvedValue([]);
    mocks.saveBootstrap.mockResolvedValue(undefined);
    mocks.changeOutbox.mockResolvedValue([]);
    mocks.dailyItems = [];
    mocks.changeDailyOutbox.mockImplementation(async (fn: (items: typeof mocks.dailyItems) => typeof mocks.dailyItems) =>
      (mocks.dailyItems = fn(mocks.dailyItems)));
    mocks.loadDailyOutbox.mockImplementation(async () => mocks.dailyItems);
    mocks.loadDailyEntry.mockResolvedValue(undefined);
    mocks.saveDailyEntry.mockResolvedValue(undefined);
    mocks.deleteDraft.mockResolvedValue(undefined);
    mocks.setReachListener.mockReset();
    mocks.setToken.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("يجلب التغييرات تلقائياً كل فترة المزامنة أثناء استخدام الصفحة", async () => {
    const { start } = await import("./sync");
    await start(session);
    await Promise.resolve();
    mocks.api.mockClear();

    await vi.advanceTimersByTimeAsync(15_000);

    expect(mocks.api).toHaveBeenCalledWith("/sync/bootstrap");
  });

  it.each([
    ["التبويب المخفي", { hidden: true, hash: "" }],
  ])("لا يحدّث البيانات أثناء %s", async (_, page) => {
    vi.stubGlobal("document", { hidden: page.hidden, addEventListener: vi.fn() });
    vi.stubGlobal("location", { hash: page.hash });
    const { start } = await import("./sync");
    await start(session);
    await Promise.resolve();
    mocks.api.mockClear();

    await vi.advanceTimersByTimeAsync(30_000);

    expect(mocks.api).not.toHaveBeenCalled();
  });

  it("يحدّث الإشعارات دون استبدال كشف الأسبوع بالبيانات الجديدة", async () => {
    vi.stubGlobal("location", { hash: "#/week/1/2026-12-14" });
    mocks.api.mockImplementation(async (path: string) => path === "/notifications"
      ? { items: [{ readAt: null }] }
      : {});
    const { start } = await import("./sync");
    await start(session);
    await Promise.resolve();
    mocks.api.mockClear();

    await vi.advanceTimersByTimeAsync(15_000);

    expect(mocks.api).toHaveBeenCalledWith("/notifications");
    expect(mocks.api).not.toHaveBeenCalledWith("/sync/bootstrap");
  });

  it("يحفظ رفض الخادم على السجل المحلي ولا يحذف الأمر من طابور اليوم", async () => {
    const key = "a262c3b2-6af6-4b79-9c73-dbf6b11b3c23";
    const entry = {
      circleId: 7, date: "2026-12-05", savedAt: "2026-12-05T00:00:00.000Z",
      entries: {
        12: {
          attendance: "present", note: "", attendanceStatus: "queued", attendanceCommandKey: key,
          recitations: [], savedAt: "2026-12-05T00:00:00.000Z",
        },
      },
    };
    mocks.loadDailyEntry.mockResolvedValue(entry);
    const { ApiFailure } = await import("./api");
    mocks.api.mockRejectedValue(new ApiFailure(422, "validation", "رفض التحقق"));
    const { start, enqueueDaily, flushDaily } = await import("./sync");
    await start(session);
    await enqueueDaily({
      kind: "attendance",
      payload: { idempotencyKey: key, circleId: 7, date: "2026-12-05", studentId: 12, status: "present", note: "" },
    });
    await flushDaily();

    expect(mocks.dailyItems).toHaveLength(1);
    expect(mocks.dailyItems[0]!.failed).toBe("رفض التحقق");
    expect(mocks.saveDailyEntry).toHaveBeenLastCalledWith(expect.objectContaining({
      entries: expect.objectContaining({ 12: expect.objectContaining({ attendanceStatus: "rejected", attendanceError: "رفض التحقق" }) }),
    }));
  });
});
