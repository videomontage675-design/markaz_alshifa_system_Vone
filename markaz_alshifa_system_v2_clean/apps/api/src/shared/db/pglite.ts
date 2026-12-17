import { PGlite, types } from "@electric-sql/pglite";
import type { Db, Queryable } from "./db";

/** dataDir: مجلد للحفظ الدائم محلياً، أو undefined لقاعدة في الذاكرة (الاختبارات). */
export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const pg = await PGlite.create(dataDir, {
    parsers: { [types.DATE]: (v: string) => v },
  });

  const wrap = (c: { query: PGlite["query"] }): Queryable => ({
    async query<T>(text: string, params?: unknown[]) {
      const r = await c.query<T>(text, params as unknown[]);
      return r.rows;
    },
  });

  return {
    ...wrap(pg),
    async exec(sql) {
      await pg.exec(sql);
    },
    tx(fn) {
      return pg.transaction((t) => fn(wrap(t)));
    },
    async close() {
      await pg.close();
    },
  };
}
