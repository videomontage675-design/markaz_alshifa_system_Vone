// حفظ الكشف الأول بعد مراجعته (ق-02): كل طالب برقم فريد (R1)، والتكرار لا يُحفظ حتى يؤكَّد (R2).
import { nameKey } from "@alshifa/domain";
import type { Db } from "../db/db";
import type { AuthUser } from "../auth/sessions";
import { badRequest, conflict, requireRole } from "../http";
import { circleInScope } from "./organization";
import { parseNewStudent } from "./students";

export async function commitRoster(db: Db, user: AuthUser, circleId: number, body: unknown): Promise<{ ids: number[] }> {
  requireRole(user, "admin");
  const rows = (body as { rows?: unknown })?.rows;
  if (!Array.isArray(rows) || !rows.length || rows.length > 300) throw badRequest("الكشف فارغ أو أطول من المسموح.");
  const parsed = rows.map((r: Record<string, unknown>) => ({
    ...parseNewStudent({ ...r, circleId }),
    confirmDuplicate: r.confirmDuplicate === true,
  }));

  return db.tx(async (q) => {
    const circle = await circleInScope(q, user, circleId);
    const keys = parsed.map((p) => nameKey(p.fullName));
    const existing = await q.query<{ id: number; name_key: string }>(
      `select st.id, st.name_key from students st join circles c on c.id = st.circle_id
        where c.branch_id = $1 and st.name_key = any($2::text[])`, [circle.branch_id, keys]);
    const unconfirmed = parsed.filter((p, i) =>
      !p.confirmDuplicate && (existing.some((e) => e.name_key === keys[i]) || keys.indexOf(keys[i]!) !== i));
    if (unconfirmed.length) {
      throw conflict(`في الكشف ${unconfirmed.length} اسم مكرر يحتاج تأكيداً.`, { names: unconfirmed.map((u) => u.fullName) });
    }
    const ids = await q.query<{ id: number }>(
      `insert into students (full_name, name_key, gender, birth_year, circle_id, guardian_phone, enrolled_on,
                             memorization_direction, notebook_order, initial_hifz_unit, initial_hifz_from, initial_hifz_to)
       select u.full_name, u.name_key, $1, u.birth_year, $2, u.phone, coalesce(u.enrolled, current_date), u.direction,
              (select coalesce(max(notebook_order), 0) from students where circle_id = $2) + u.ord,
              u.hu, u.hf, u.ht
         from unnest($3::text[], $4::text[], $5::smallint[], $6::text[], $7::date[], $8::text[], $9::int[],
                     $10::text[], $11::smallint[], $12::smallint[])
              as u(full_name, name_key, birth_year, phone, enrolled, direction, ord, hu, hf, ht)
       order by u.ord
       returning id`,
      [circle.gender, circle.id, parsed.map((p) => p.fullName), keys, parsed.map((p) => p.birthYear),
       parsed.map((p) => p.guardianPhone), parsed.map((p) => p.enrolledOn), parsed.map((p) => p.direction),
       parsed.map((_, i) => i + 1), parsed.map((p) => p.baseline?.unit ?? null),
       parsed.map((p) => p.baseline?.from ?? null), parsed.map((p) => p.baseline?.to ?? null)],
    );
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'roster_import', 'circle', $2, $3)",
      [user.id, String(circleId), JSON.stringify({ count: ids.length })],
    );
    return { ids: ids.map((r) => r.id) };
  });
}

