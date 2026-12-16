// أرقام الآيات من الرفع إلى الإحصاء (ADR-0008)، وقبول الرفع دونها من تطبيق لم يتحدّث.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prefillEntry, unpackFacts, type Bootstrap, type Range, type WeekCommand } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1", SUP = "sup.anaqib";
const W1 = "2026-11-21", W2 = "2026-11-28", W3 = "2026-12-05";
let db: Db, app: ReturnType<typeof createApp>, b: Bootstrap;
const tokens: Record<string, string> = {};
const a = (n: number, fromAyah: number, toAyah: number): Range => ({ unit: "surah", from: n, to: n, fromAyah, toAyah });

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 2, otherPerCircle: 1 });
  app = createApp(db, { allowedOrigins: [], now: () => new Date("2026-12-05T08:00:00Z") });
  for (const u of ["manager", SUP]) {
    const r = await app.request("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }) });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
  b = (await call(SUP, "/sync/bootstrap")).body;
}, 60000);
afterAll(() => db.close());

const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, { method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" }, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, body: (await res.json()) as any };
};
const command = (week: string, hifz: Range, review: Range | null = null): WeekCommand => {
  const c = b.circles[0]!;
  return {
    idempotencyKey: crypto.randomUUID(), circleId: c.id, weekStart: week, meetingDays: c.meetingDays,
    records: b.students.filter((s) => s.circleId === c.id).map((s) => ({ studentId: s.id, ...prefillEntry(undefined, s.direction), grade: "good", hifz, review })),
  };
};
const put = (cmd: unknown) => call(SUP, "/weeks", "PUT", cmd);

describe("أرقام الآيات", () => {
  it("تُحفظ وتعود كما رُفعت، والمراجعة من سورة إلى سورة بلا آيات", async () => {
    const r = await put(command(W1, a(2, 1, 14), { unit: "surah", from: 93, to: 114 }));
    expect(r.status).toBe(200);
    expect(r.body.records[0]).toMatchObject({ hifz: a(2, 1, 14), review: { unit: "surah", from: 93, to: 114 } });
    expect(r.body.records[0].review).not.toHaveProperty("fromAyah");
  });
  it("آية خارج السورة، ونصف نطاق، وآيات لسورتين: كلها تُرفض", async () => {
    expect((await put(command(W2, a(78, 1, 41)))).status).toBe(422);
    expect((await put(command(W2, { unit: "surah", from: 78, to: 78, fromAyah: 1 }))).status).toBe(400);
    expect((await put(command(W2, { unit: "surah", from: 78, to: 79, fromAyah: 1, toAyah: 5 }))).status).toBe(422);
  });
  it("التراجع داخل السورة يحتاج تأكيداً (R8)، والتقدّم داخلها يظهر في الإحصاء", async () => {
    expect((await put(command(W2, a(2, 1, 10)))).status).toBe(422);
    expect((await put(command(W2, a(2, 15, 25)))).status).toBe(200);
    const facts = unpackFacts((await call("manager", "/insights")).body);
    expect(facts.filter((f) => f.week === W2).map((f) => f.advanced)).toEqual([true, true]);
  });
  it("تطبيق لم يتحدّث بعد يرفع دون آيات، ويُقبل", async () => {
    const r = await put(command(W3, { unit: "surah", from: 2, to: 2 }));
    expect(r.status).toBe(200);
    expect(r.body.records[0].hifz).toEqual({ unit: "surah", from: 2, to: 2 });
  });
  it("القاعدة نفسها ترفض نصف نطاق وآيات الجزء", async () => {
    await expect(db.query("update weekly_records set hifz_from_ayah = 1 where week_start = $1", [W3])).rejects.toThrow(/hifz_ayah/);
    await expect(db.query("update weekly_records set hifz_unit = 'juz', hifz_from_ayah = 1, hifz_to_ayah = 2 where week_start = $1", [W3])).rejects.toThrow(/hifz_ayah/);
    await expect(db.query("update weekly_records set review_unit = null, review_from = null, review_to = null, review_from_ayah = 1, review_to_ayah = 2 where week_start = $1", [W3])).rejects.toThrow(/review_ayah/);
  });
});
