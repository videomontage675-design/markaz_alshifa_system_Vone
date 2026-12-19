// الإشعارات اليدوية (قرار صاحب المشروع، 17 ديسمبر 2026): من يرسل، وإلى من، ومن يرى من قرأ.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
let db: Db, app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

const login = async (username: string) => {
  const r = await app.request("/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password: PASSWORD }),
  });
  tokens[username] = ((await r.json()) as { token: string }).token;
};
const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
const id = async (username: string) => (await db.query<{ id: number }>("select id from users where username = $1", [username]))[0]!.id;
const branch = async (name: string) => (await db.query<{ id: number }>("select id from branches where name = $1", [name]))[0]!.id;
const send = (user: string, target: unknown, body = "اجتماع المشرفين الخميس بعد العصر في المقر.", kind = "circular") =>
  call(user, "/announcements", "POST", { kind, body, target });

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 1, otherPerCircle: 1 });
  app = createApp(db, { allowedOrigins: [] });
  for (const u of ["manager", "admin", "sup.anaqib", "sup.dhayah", "sup.wadi"]) await login(u);
  // معلم في حلقة بعناقب؛ نطاق المعلم يُسند إلى الحلقة لا إلى الفرع.
  await call("admin", "/admin/roles/teacher", "PUT", { label: "معلم", workspace: "supervisor", scope: "circles", permissions: ["insights.view"] });
  const [circle] = await db.query<{ id: number }>(
    "select c.id from circles c join branches b on b.id = c.branch_id where b.name = 'عناقب' order by c.id limit 1",
  );
  await call("admin", "/admin/users", "POST", { username: "teacher.anaqib", displayName: "معلم عناقب", role: "teacher", password: PASSWORD, circleIds: [circle!.id] });
  await login("teacher.anaqib");
}, 120000);
afterAll(() => db.close());

describe("المديرة ترسل", () => {
  it("تعميم لدور كامل: يصل كل مشرف في صندوقه، والعدد ظاهر قبل الإرسال", async () => {
    expect((await call("manager", "/announcements/preview", "POST", { target: { type: "roles", roles: ["supervisor"] } })).body.count).toBe(5);
    const r = await send("manager", { type: "roles", roles: ["supervisor"] });
    expect(r.status).toBe(200);
    expect(r.body.announcement).toMatchObject({ kind: "circular", to: "مشرف الفرع", total: 5, read: 0, sender: "مديرة المركز" });
    const inbox = (await call("sup.dhayah", "/notifications")).body.items;
    expect(inbox[0]).toMatchObject({ kind: "announcement", title: "تعميم من مديرة المركز", body: "اجتماع المشرفين الخميس بعد العصر في المقر." });
  });

  it("تعرف من قرأ ومن لم يقرأ", async () => {
    const [a] = (await call("manager", "/announcements/sent")).body.items;
    await call("sup.dhayah", "/notifications/read", "POST", {});
    const r = (await call("manager", `/announcements/${a.id}`)).body;
    expect(r.announcement).toMatchObject({ total: 5, read: 1 });
    expect(r.recipients.find((x: any) => x.name === "مشرف ضية").readAt).toBeTruthy();
    expect(r.recipients.filter((x: any) => !x.readAt)).toHaveLength(4);
  });

  it("إنذار لشخص بعينه، وإلى فرع، وإلى الجميع (دونها هي)", async () => {
    expect((await send("manager", { type: "users", userIds: [await id("sup.wadi")] }, "تأخر رفع الكشوف.", "warning")).body.announcement)
      .toMatchObject({ kind: "warning", to: "مشرف وبرة والعين والوادي", total: 1 });
    expect((await send("manager", { type: "branches", branchIds: [await branch("عناقب")] })).body.announcement).toMatchObject({ to: "عناقب", total: 2 });
    const all = (await send("manager", { type: "all" })).body.announcement;
    expect(all.total).toBe((await db.query("select 1 from users where is_active")).length - 1);
  });
});

describe("المشرف يرسل: إلى فروعه وإلى المديرة فقط", () => {
  it("«الجميع» عند المشرف = حسابات فرعه والمديرة", async () => {
    const r = (await send("sup.anaqib", { type: "all" }, "الحلقة الثالثة لا تنعقد غداً.", "message")).body.announcement;
    expect(r.total).toBe(2);
    expect((await call("teacher.anaqib", "/notifications")).body.items[0].title).toBe("رسالة من مشرف عناقب");
    expect((await call("manager", "/notifications")).body.items[0].title).toBe("رسالة من مشرف عناقب");
    expect((await call("sup.dhayah", "/notifications")).body.items.some((n: any) => n.title === "رسالة من مشرف عناقب")).toBe(false);
  });

  it("لا يرسل إلى مشرف فرع آخر، ولا إلى فرع غير فرعه", async () => {
    expect((await send("sup.anaqib", { type: "users", userIds: [await id("sup.dhayah")] })).status).toBe(403);
    expect((await send("sup.anaqib", { type: "branches", branchIds: [await branch("ضية")] })).status).toBe(403);
    // «دور المشرفين» لا يضم أحداً في نطاقه غيره هو
    expect((await send("sup.anaqib", { type: "roles", roles: ["supervisor"] })).status).toBe(400);
  });

  it("خيارات النموذج لا تعرض إلا من يجوز: فرعه، ومن فيه، والمديرة", async () => {
    const o = (await call("sup.anaqib", "/announcements/options")).body;
    expect(o.branches.map((b: any) => b.name)).toEqual(["عناقب"]);
    expect(o.users.map((u: any) => u.name).sort()).toEqual(["مديرة المركز", "معلم عناقب"].sort());
  });
});

describe("من يرى من قرأ", () => {
  it("المرسِل يرى ما أرسله وحده، والمديرة ترى كل المرسَل في المركز", async () => {
    const mine = (await call("sup.anaqib", "/announcements/sent")).body.items;
    expect(mine.every((a: any) => a.sender === "مشرف عناقب")).toBe(true);
    const managers = (await call("manager", "/announcements/sent")).body.items;
    expect(managers.some((a: any) => a.sender === "مشرف عناقب")).toBe(true);
    expect((await call("manager", `/announcements/${mine[0].id}`)).status).toBe(200);
    const fromManager = managers.find((a: any) => a.sender === "مديرة المركز");
    expect((await call("sup.anaqib", `/announcements/${fromManager.id}`)).status).toBe(403);
    expect((await call("sup.anaqib", "/announcements/999999")).status).toBe(404);
  });

  it("من لا يملك الإذن لا يرسل ولا يرى المرسَل، والنوع والنص يُفحصان", async () => {
    expect((await send("admin", { type: "all" })).status).toBe(403);
    expect((await call("teacher.anaqib", "/announcements/sent")).status).toBe(403);
    expect((await send("manager", { type: "all" }, "نص", "gossip")).status).toBe(400);
    expect((await send("manager", { type: "all" }, "   ")).status).toBe(400);
    expect((await send("manager", { type: "roles", roles: [] })).status).toBe(400);
  });
});
