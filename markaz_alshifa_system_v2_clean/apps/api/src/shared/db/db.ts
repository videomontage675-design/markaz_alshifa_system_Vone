// واجهة قاعدة البيانات الموحدة. التنفيذ نوعان، والشيفرة لا تعرف أيهما يعمل (ن-1، ن-5):
//   - pg: أي PostgreSQL عبر DATABASE_URL (Supabase في التشغيل، أو غيره عند النقل).
//   - PGlite: PostgreSQL داخل العملية، للتطوير المحلي والاختبارات دون حسابات.

export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  /** تنفيذ ملف SQL متعدد الجمل (للترحيلات فقط). */
  exec(sql: string): Promise<void>;
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function one<T>(q: Queryable, text: string, params?: unknown[]): Promise<T | undefined> {
  const rows = await q.query<T>(text, params);
  return rows[0];
}
