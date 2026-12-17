import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "./store";

const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  loadBootstrap: vi.fn(),
  loadOutbox: vi.fn(),
  saveBootstrap: vi.fn(),
  changeOutbox: vi.fn(),
  deleteDraft: vi.fn(),
  setReachListener: vi.fn(),
  setToken: vi.fn(),
}));

vi.mock("./api", () => ({
  api: mocks.api,
  ApiFailure: class ApiFailure extends Error {
    status = 400;
  },
  setReachListener: mocks.setReachListener,
  setToken: mocks.setToken,
}));

vi.mock("./store", () => ({
  changeOutbox: mocks.changeOutbox,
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
    ["إدخال كشف أسبوع", { hidden: false, hash: "#/week/1/2026-12-14" }],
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
});
