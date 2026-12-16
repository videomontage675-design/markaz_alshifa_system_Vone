import pg from "pg";
import type { Db, Queryable } from "./db";

// التواريخ (date) تُعاد نصاً «YYYY-MM-DD» كما يتوقعها المجال، لا كائن Date بتوقيت محلي.
pg.types.setTypeParser(1082, (v: string) => v);

/** poolSize: على Vercel كل نسخة من الدالة تفتح اتصالاتها، والمجمّع (6543) يوزّعها؛ يحدده main/config.ts. */
export function createPgDb(connectionString: string, poolSize = 5): Db {
  const pool = new pg.Pool({
    connectionString,
    max: poolSize,
    // Supabase وأغلب المزوّدين يتطلبون TLS. [يُراجع في LLD عند ربط المشروع]
    ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false },
  });

  const wrap = (c: pg.Pool | pg.PoolClient): Queryable => ({
    async query<T>(text: string, params?: unknown[]) {
      const r = await c.query(text, params as unknown[]);
      return r.rows as T[];
    },
  });

  return {
    ...wrap(pool),
    async exec(sql) {
      await pool.query(sql);
    },
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(wrap(client));
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback");
        throw e;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}
