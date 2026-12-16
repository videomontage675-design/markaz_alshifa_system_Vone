// حفظ الكشف الأول بعد مراجعته (ق-02): كل طالب برقم فريد (R1)، والتكرار لا يُحفظ حتى يؤكَّد (R2).
import { nameKey } from "@alshifa/domain";
import type { Db } from "../../../shared/db/db";
import type { AuthUser } from "../../identity/index";
import { badRequest, conflict } from "../../../shared/http";
import { authorize } from "../../access/index";
import { circleInScope } from "../../organization/index";
import { parseNewStudent } from "./students";
import { positionColumns, positionSqlTypes, positionValues } from "../../../shared/persistence/positions";

export async function commitRoster(db: Db, user: AuthUser, circleId: number, body: unknown): Promise<{ ids: number[] }> {
  authorize(user, "students.roster");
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
    // أعمدة موضع الكشف الأول من positions.ts: شكل الموضع لا يُكتب هنا
    const pos = positionColumns("baseline");
    const posTypes = positionSqlTypes("baseline");
    const posValues = parsed.map((p) => positionValues(p.baseline, "baseline"));
    const ids = await q.query<{ id: number }>(
      `insert into students (full_name, name_key, gender, birth_year, circle_id, guardian_phone, enrolled_on,
                             memorization_direction, notebook_order, ${pos.join(", ")})
       select u.full_name, u.name_key, $1, u.birth_year, $2, u.phone, coalesce(u.enrolled, current_date), u.direction,
              (select coalesce(max(notebook_order), 0) from students where circle_id = $2) + u.ord,
              ${pos.map((c) => `u.${c}`).join(", ")}
         from unnest($3::text[], $4::text[], $5::smallint[], $6::text[], $7::date[], $8::text[], $9::int[],
                     ${posTypes.map((t, i) => `$${i + 10}::${t}[]`).join(", ")})
              as u(full_name, name_key, birth_year, phone, enrolled, direction, ord, ${pos.join(", ")})
       order by u.ord
       returning id`,
      [circle.gender, circle.id, parsed.map((p) => p.fullName), keys, parsed.map((p) => p.birthYear),
       parsed.map((p) => p.guardianPhone), parsed.map((p) => p.enrolledOn), parsed.map((p) => p.direction),
       parsed.map((_, i) => i + 1), ...pos.map((_, c) => posValues.map((v) => v[c]))],
    );
    await q.query(
      "insert into audit_log (user_id, action, entity, entity_id, details) values ($1, 'roster_import', 'circle', $2, $3)",
      [user.id, String(circleId), JSON.stringify({ count: ids.length })],
    );
    return { ids: ids.map((r) => r.id) };
  });
}

