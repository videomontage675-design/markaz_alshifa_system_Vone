import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => new Map<string, unknown>());

vi.mock("idb-keyval", () => ({
  createStore: () => ({}),
  get: async (key: string) => data.get(key),
  set: async (key: string, value: unknown) => { data.set(key, value); },
  del: async (key: string) => { data.delete(key); },
  keys: async () => [...data.keys()],
  update: async (key: string, updater: (value: unknown) => unknown) => {
    data.set(key, updater(data.get(key)));
  },
}));

describe("التخزين اليومي على الجهاز", () => {
  beforeEach(() => {
    data.clear();
    vi.resetModules();
  });

  it("يرحّل مسودات الحفظ والمراجعة القديمة دون فقد الملاحظة", async () => {
    const stored = {
      circleId: 8, date: "2026-12-05", savedAt: "2026-12-05T00:00:00.000Z",
      entries: {
        21: {
          attendance: "present", hifz: { unit: "surah", from: 1, to: 2 },
          review: { unit: "juz", from: 3, to: 4 }, note: "مراجعة نافعة",
          savedAt: "2026-12-05T00:00:00.000Z",
        },
      },
    };
    data.set("daily:8:2026-12-05", stored);
    const { loadDailyEntry } = await import("./store");

    const migrated = await loadDailyEntry(8, "2026-12-05");

    expect(migrated?.entries[21]).toMatchObject({
      attendance: "present",
      note: "مراجعة نافعة",
      attendanceStatus: "saved",
      recitations: [
        { typeCode: "new_memorization", range: stored.entries[21].hifz, note: "", syncStatus: "saved" },
        { typeCode: "review", range: stored.entries[21].review, note: "", syncStatus: "saved" },
      ],
    });
    expect(data.get("daily:8:2026-12-05")).toMatchObject({ entries: { 21: { recitations: expect.any(Array) } } });
  });

  it("يبقي سجل اليوم وطابور المزامنة بعد الخروج", async () => {
    const { clearSession, loadDailyOutbox } = await import("./store");
    data.set("daily:8:2026-12-05", { circleId: 8, date: "2026-12-05", entries: {} });
    data.set("daily-outbox", [{ command: { kind: "attendance", payload: { idempotencyKey: "key" } } }]);
    data.set("session", { token: "expired" });

    await clearSession();

    expect(data.has("daily:8:2026-12-05")).toBe(true);
    expect(await loadDailyOutbox()).toHaveLength(1);
    expect(data.has("session")).toBe(false);
  });
});
