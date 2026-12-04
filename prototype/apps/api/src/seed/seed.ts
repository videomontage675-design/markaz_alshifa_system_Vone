// بيانات وهمية للعرض (قواعد prototype §2-6): الأسماء مولّدة، وأرقام الجوال تبدأ بأصفار فلا تخص أحداً.
// الفروع والمشرفون بحسب §2 من وثيقة المتطلبات؛ الأشخاص كلهم وهميون.
import { nameKey } from "@alshifa/domain";
import type { Db, Queryable } from "../db/db";
import { hashPassword } from "../auth/password";

const BRANCHES = ["وبرة", "العين", "الوادي", "الشرقي", "بني جعفر", "عناقب", "ضية", "العراري"] as const;

// §2: مشرف لوبرة والعين والوادي، ومشرف للشرقي وبني جعفر، ومشرف لعناقب، ومشرف لضية، ومشرفة للعراري
const SUPERVISORS: { username: string; displayName: string; branches: (typeof BRANCHES)[number][] }[] = [
  { username: "sup.wadi", displayName: "مشرف وبرة والعين والوادي", branches: ["وبرة", "العين", "الوادي"] },
  { username: "sup.sharqi", displayName: "مشرف الشرقي وبني جعفر", branches: ["الشرقي", "بني جعفر"] },
  { username: "sup.anaqib", displayName: "مشرف عناقب", branches: ["عناقب"] },
  { username: "sup.dhayah", displayName: "مشرف ضية", branches: ["ضية"] },
  { username: "sup.arari", displayName: "مشرفة العراري", branches: ["العراري"] },
];

const MALE = ["محمد", "أحمد", "عبدالله", "علي", "عمر", "يوسف", "خالد", "إبراهيم", "سالم", "حسن", "عبدالرحمن", "صالح", "ياسر", "مصطفى", "حمزة", "أنس", "زيد", "معاذ", "بلال", "طارق"];
const FEMALE = ["فاطمة", "مريم", "عائشة", "خديجة", "آمنة", "سارة", "زينب", "أسماء", "رقية", "هاجر", "حفصة", "سمية", "نور", "إيمان", "هدى", "رحمة", "صفية", "جنى", "ملاك", "شيماء"];
const FAMILY = ["القاسمي", "الحميري", "العبسي", "الشرعبي", "المخلافي", "الصبري", "الأغبري", "الشميري", "الجبري", "الحكيمي"];
const CIRCLE_NAMES = ["النور", "الفرقان", "البيان", "الهدى", "الإحسان", "الرحمة", "التقوى", "اليقين"];

/** مولّد أرقام حتمي: البيانات نفسها في كل تشغيل. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export interface SeedOptions {
  password: string;
  /** عدد الطلاب في حلقات عناقب (فرع التجربة) وفي غيرها */
  anaqibPerCircle?: number;
  otherPerCircle?: number;
}

export async function seed(db: Db, opts: SeedOptions): Promise<{ users: string[] }> {
  const rand = rng(20261205);
  const pick = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)]!;
  const passwordHash = await hashPassword(opts.password);

  return db.tx(async (q: Queryable) => {
    const existing = await q.query("select 1 from users limit 1");
    if (existing.length) throw new Error("القاعدة فيها بيانات: البذر يعمل على قاعدة فارغة فقط.");

    const branchId = new Map<string, number>();
    for (const name of BRANCHES) {
      const [b] = await q.query<{ id: number }>("insert into branches (name) values ($1) returning id", [name]);
      branchId.set(name, b!.id);
    }

    const users = ["manager", "admin", ...SUPERVISORS.map((s) => s.username)];
    await q.query(
      `insert into users (username, display_name, role, password_hash) values
        ('manager', 'مديرة المركز', 'manager', $1), ('admin', 'مسؤول النظام', 'admin', $1)`,
      [passwordHash],
    );
    for (const s of SUPERVISORS) {
      const [u] = await q.query<{ id: number }>(
        "insert into users (username, display_name, role, password_hash) values ($1, $2, 'supervisor', $3) returning id",
        [s.username, s.displayName, passwordHash],
      );
      for (const b of s.branches) {
        await q.query("insert into supervisor_branches (user_id, branch_id) values ($1, $2)", [u!.id, branchId.get(b)]);
      }
    }

    let phone = 0;
    const fakePhone = () => `000000${String(++phone).padStart(3, "0")}`;

    for (const branch of BRANCHES) {
      const bId = branchId.get(branch)!;
      const isPilot = branch === "عناقب";
      const circleCount = isPilot ? 4 : 2; // §9: كشوف عناقب الأربع
      for (let ci = 0; ci < circleCount; ci++) {
        const gender = ci % 2 === 0 ? "male" : "female";
        const teacherFirst = gender === "male" ? pick(MALE) : pick(FEMALE);
        const [t] = await q.query<{ id: number }>(
          "insert into teachers (full_name, phone, branch_id) values ($1, $2, $3) returning id",
          [`${gender === "male" ? "الأستاذ" : "الأستاذة"} ${teacherFirst} ${pick(FAMILY)}`, fakePhone(), bId],
        );
        const [c] = await q.query<{ id: number }>(
          `insert into circles (branch_id, teacher_id, name, gender, meeting_days)
           values ($1, $2, $3, $4, $5) returning id`,
          [bId, t!.id, `حلقة ${CIRCLE_NAMES[(ci + bId) % CIRCLE_NAMES.length]}`, gender, rand() < 0.5 ? 4 : 5],
        );
        const n = isPilot ? (opts.anaqibPerCircle ?? 20) : (opts.otherPerCircle ?? 8);
        for (let si = 0; si < n; si++) {
          const first = gender === "male" ? pick(MALE) : pick(FEMALE);
          const fullName = `${first} ${pick(MALE)} ${pick(MALE)} ${pick(FAMILY)}`;
          await q.query(
            `insert into students (full_name, name_key, gender, birth_year, circle_id, guardian_phone,
                                   enrolled_on, memorization_direction, notebook_order)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [fullName, nameKey(fullName), gender, 2010 + Math.floor(rand() * 9), c!.id, fakePhone(),
             "2026-09-01", rand() < 0.7 ? "backward" : "forward", si + 1],
          );
        }
      }
    }
    return { users };
  });
}
