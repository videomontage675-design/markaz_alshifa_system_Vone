// لا يصل إلى البيانات إلا الخادم: المفتاح العام في Supabase (anon، authenticated) مغلق (ADR-0005، ن-2).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import type { Db } from "../src/shared/db/db";

let db: Db;
beforeAll(async () => {
  db = await createPgliteDb();
  // كما يأتي مشروع Supabase الجديد: كل جدول جديد مفتوح للدورين
  await db.exec(`create role anon; create role authenticated;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;`);
  await migrate(db);
}, 60000);
afterAll(() => db.close());

const as = (role: string, sql: string) => db.tx(async (q) => {
  await q.query(`set local role ${role}`);
  return q.query(sql);
});

describe("الوصول العام إلى القاعدة", () => {
  it("كل جدول محمي على مستوى الصفوف، ومنها ما يُضاف لاحقاً", async () => {
    const open = await db.query("select tablename from pg_tables where schemaname = 'public' and not rowsecurity");
    expect(open).toEqual([]);
  });

  it.each(["anon", "authenticated"])("لا يقرأ %s ولا يكتب", async (role) => {
    for (const { tablename } of await db.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public'")) {
      await expect(as(role, `select 1 from "${tablename}"`), tablename).rejects.toThrow(/permission denied/);
    }
    await expect(as(role, "insert into branches (name) values ('x')")).rejects.toThrow(/permission denied/);
  });

  it("والجدول الجديد لا يُفتح للدورين تلقائياً", async () => {
    await db.tx(async (q) => {
      await q.query("create table later_table (id integer)");
      const [r] = await q.query("select has_table_privilege('anon', 'later_table', 'select') a, has_table_privilege('authenticated', 'later_table', 'insert') b");
      expect(r).toEqual({ a: false, b: false });
      await q.query("drop table later_table");
    });
  });

  it("والخادم يعمل كما كان", async () => {
    await db.query("insert into branches (name) values ('فرع')");
    expect(await db.query("select name from branches")).toEqual([{ name: "فرع" }]);
  });
});
