// بيانات وهمية للعرض (قواعد prototype §2-6): الأسماء مولّدة، وأرقام الجوال تبدأ بأصفار فلا تخص أحداً.
// الفروع والمشرفون بحسب §2 من وثيقة المتطلبات؛ الأشخاص كلهم وهميون.
import { nameKey } from "@alshifa/domain";
import type { Db, Queryable } from "../shared/db/db";
import { hashPassword } from "../modules/identity/index";
import { computeMonthly } from "../modules/monthly/index";
import type { CircleRow } from "../modules/organization/index";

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
  /** يضيف حساباً تجريبياً لنطاق حلقة واحدة لاختبارات الواجهة فقط. */
  includeDemoTeacher?: boolean;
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
    // البيانات التجريبية: كل الفروع بدأت في النظام من أول أسبوع في سجلها (R27).
    // واختبارات الترحيل تبذر قاعدة أقدم من 0008 لا عمود فيها، فيملؤه الترحيل نفسه.
    const [hasLaunch] = await q.query(
      "select 1 from information_schema.columns where table_name = 'branches' and column_name = 'live_from'");
    if (hasLaunch) await q.query("update branches set live_from = $1", [HISTORY_WEEKS[0]]);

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
      // user_branches منذ 0009؛ وقبله supervisor_branches (اختبارات الترحيل تبذر قاعدة بمخطط قديم)
      const [{ table } = { table: "user_branches" }] = await q.query<{ table: string }>(
        "select case when to_regclass('user_branches') is null then 'supervisor_branches' else 'user_branches' end as table");
      for (const b of s.branches) {
        await q.query(`insert into ${table} (user_id, branch_id) values ($1, $2)`, [u!.id, branchId.get(b)]);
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
        const rows = Array.from({ length: n }, (_, si) => {
          const first = gender === "male" ? pick(MALE) : pick(FEMALE);
          const fullName = `${first} ${pick(MALE)} ${pick(MALE)} ${pick(FAMILY)}`;
          return {
            fullName, key: nameKey(fullName), birthYear: 2010 + Math.floor(rand() * 9),
            phone: fakePhone(), direction: rand() < 0.7 ? "backward" : "forward", order: si + 1,
          };
        });
        // جملة واحدة لكل حلقة: الاتصال البطيء لا يحتمل مئات الرحلات داخل معاملة واحدة
        await q.query(
          `insert into students (full_name, name_key, gender, birth_year, circle_id, guardian_phone,
                                 enrolled_on, memorization_direction, notebook_order)
           select u.full_name, u.name_key, $1, u.birth_year, $2, u.phone, date '2026-09-01', u.direction, u.ord
             from unnest($3::text[], $4::text[], $5::smallint[], $6::text[], $7::text[], $8::int[])
                  as u(full_name, name_key, birth_year, phone, direction, ord)`,
          [gender, c!.id, rows.map((r) => r.fullName), rows.map((r) => r.key), rows.map((r) => r.birthYear),
           rows.map((r) => r.phone), rows.map((r) => r.direction), rows.map((r) => r.order)],
        );
      }
    }
    if (opts.includeDemoTeacher) {
      const teacherRole = await q.query("select 1 from roles where code = 'teacher' and scope = 'circles'");
      if (!teacherRole.length) {
        throw new Error("ترحيل نطاق المعلم غير مطبق؛ لا يمكن إنشاء حساب E2E.");
      }
      const [teacher] = await q.query<{ id: number }>(
        "insert into users (username, display_name, role, password_hash) values ('teacher.demo', 'معلم التجربة', 'teacher', $1) returning id",
        [passwordHash],
      );
      const [circle] = await q.query<{ id: number }>("select id from circles where status = 'active' order by id limit 1");
      if (!circle) throw new Error("لا توجد حلقة نشطة لحساب معلم E2E.");
      await q.query("insert into user_circles (user_id, circle_id) values ($1, $2)", [teacher!.id, circle.id]);
      users.push("teacher.demo");
    }
    return { users };
  });
}

// ═══ تاريخ أسبوعي وهمي للعرض: أكتوبر ونوفمبر 2026 ═══════════════
// أكتوبر معتمد ومقفل، ونوفمبر بانتظار الاعتماد، وطلاب بلغوا مدة الانقطاع، وأسبوع ناقص في بعض الحلقات.
// يُكتب بأوامر مجمّعة قليلة (الاتصال البطيء)، ولا يمر بمسار الرفع: هو بيانات ماضية لا أحداث.

const HISTORY_WEEKS = ["2026-10-03", "2026-10-10", "2026-10-17", "2026-10-24", "2026-10-31",
  "2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"];

export async function seedHistory(db: Db): Promise<{ submissions: number; records: number }> {
  const rand = rng(777);
  return db.tx(async (q: Queryable) => {
    const done = await q.query("select 1 from week_submissions limit 1");
    if (done.length) throw new Error("في القاعدة أسابيع مرفوعة: التاريخ الوهمي يُضاف إلى قاعدة بلا أسابيع فقط.");

    const circles = await q.query<{ id: number; branch_id: number; meeting_days: number; branch: string; sup: number }>(
      `select c.id, c.branch_id, c.meeting_days, b.name as branch,
              (select sb.user_id from user_branches sb join users su on su.id = sb.user_id and su.role = 'supervisor' where sb.branch_id = c.branch_id order by sb.user_id limit 1) as sup
         from circles c join branches b on b.id = c.branch_id order by c.id`);
    const students = await q.query<{ id: number; circle_id: number; direction: "forward" | "backward"; full_name: string; guardian_phone: string }>(
      "select id, circle_id, memorization_direction as direction, full_name, guardian_phone from students order by id");
    const [mgr] = await q.query<{ id: number }>("select id from users where role = 'manager' order by id limit 1");

    // الأسابيع الناقصة: أسبوع 21 نوفمبر في حلقتين خارج عناقب
    const others = circles.filter((c) => c.branch !== "عناقب");
    const missing = new Set([`${others[0]!.id}:2026-11-21`, `${others[3]!.id}:2026-11-21`, `${others[5]!.id}:2026-10-17`]);
    // المنقطعون: غياب كامل دون عذر في آخر 4 أسابيع (ق-09)
    const pilot = circles.filter((c) => c.branch === "عناقب").map((c) => c.id);
    const nth = (circleId: number, n: number) => {
      const inCircle = students.filter((s) => s.circle_id === circleId);
      return inCircle[n % inCircle.length]!.id;
    };
    const dropouts = new Set([nth(pilot[0]!, 3), nth(pilot[1]!, 7), nth(others[1]!.id, 2)]);

    const subs = circles.flatMap((c) => HISTORY_WEEKS.filter((w) => !missing.has(`${c.id}:${w}`)).map((w) => ({ c, w })));
    const ids = await q.query<{ id: number; circle_id: number; week_start: string }>(
      `insert into week_submissions (circle_id, week_start, meeting_days, idempotency_key, submitted_by, submitted_at, locked_at)
       select u.c, u.w, u.md, gen_random_uuid(), u.sup, x.at, x.at
         from unnest($1::int[], $2::date[], $3::smallint[], $4::int[]) as u(c, w, md, sup)
              cross join lateral (select (u.w + 5 + time '17:30') at time zone 'Asia/Aden' as at) x
       returning id, circle_id, week_start`,
      [subs.map((s) => s.c.id), subs.map((s) => s.w), subs.map((s) => s.c.meeting_days), subs.map((s) => s.c.sup)]);
    const subId = new Map(ids.map((r) => [`${r.circle_id}:${r.week_start}`, r.id]));
    const md = new Map(circles.map((c) => [c.id, c.meeting_days]));

    const cols: Record<string, unknown[]> = { sub: [], st: [], w: [], ab: [], ex: [], hu: [], hf: [], ht: [], ru: [], rf: [], rt: [], g: [], note: [] };
    const gradesList = ["excellent", "very_good", "good", "good", "average"];
    for (const st of students) {
      const back = st.direction === "backward";
      let f = back ? 70 + Math.floor(rand() * 30) : 2 + Math.floor(rand() * 8); // موضع البداية
      let grade = gradesList[Math.floor(rand() * gradesList.length)]!;
      HISTORY_WEEKS.forEach((w, wi) => {
        const sid = subId.get(`${st.circle_id}:${w}`);
        if (!sid) return;
        const days = md.get(st.circle_id)!;
        const isDrop = dropouts.has(st.id) && wi >= HISTORY_WEEKS.length - 4;
        const r = rand();
        const absence = isDrop ? days : r < 0.12 ? 1 : r < 0.16 ? 2 : 0;
        const excuse = !isDrop && absence === 0 && rand() < 0.06 ? 1 : 0;
        const old = f;
        if (!isDrop && rand() < 0.55) f = back ? Math.max(1, f - 1) : Math.min(114, f + 1);
        const [hf, ht] = back ? [f, old] : [old, f];
        const review = rand() < 0.1 ? null : back
          ? (old < 114 ? [Math.min(114, old + 1), 114] : null)
          : (old > 1 ? [1, old - 1] : null);
        if (rand() < 0.1) grade = gradesList[Math.floor(rand() * gradesList.length)]!;
        cols.sub!.push(sid); cols.st!.push(st.id); cols.w!.push(w); cols.ab!.push(absence); cols.ex!.push(excuse);
        cols.hu!.push("surah"); cols.hf!.push(hf); cols.ht!.push(ht);
        cols.ru!.push(review ? "surah" : null); cols.rf!.push(review?.[0] ?? null); cols.rt!.push(review?.[1] ?? null);
        cols.g!.push(grade); cols.note!.push(absence === days && !isDrop ? "مريض" : null);
      });
    }
    await q.query(
      `insert into weekly_records (submission_id, student_id, week_start, absence_days, excuse_days,
          hifz_unit, hifz_from, hifz_to, review_unit, review_from, review_to, grade, note)
       select * from unnest($1::bigint[], $2::int[], $3::date[], $4::smallint[], $5::smallint[], $6::text[], $7::smallint[],
                            $8::smallint[], $9::text[], $10::smallint[], $11::smallint[], $12::text[], $13::text[])`,
      [cols.sub, cols.st, cols.w, cols.ab, cols.ex, cols.hu, cols.hf, cols.ht, cols.ru, cols.rf, cols.rt, cols.g, cols.note]);

    // حالة المنقطعين وتنبيهاتهم كما لو رُفعت الأسابيع من الواجهة
    await q.query("update students set status = 'dropout' where id = any($1::int[])", [[...dropouts]]);
    for (const id of dropouts) {
      const st = students.find((s) => s.id === id)!;
      const c = circles.find((x) => x.id === st.circle_id)!;
      await q.query(
        `insert into notifications (user_id, kind, title, body, link, dedupe_key, created_at)
         select u, 'dropout', $2, $3, $4, $5, timestamptz '2026-11-28 19:00+03' from unnest($1::int[]) as u`,
        [[c.sup, mgr!.id], `انقطاع: ${st.full_name}`,
         `غاب 4 أسابيع متتالية دون عذر. فرع ${c.branch}. جوال ولي الأمر: ${st.guardian_phone}`,
         `#/circle/${c.id}`, `dropout:${id}:2026-11-28`]);
    }
    // إشعارات رفع آخر أسبوع للمديرة (ق-07)
    await q.query(
      `insert into notifications (user_id, kind, title, body, link, dedupe_key, created_at, read_at)
       select $1, 'week_submitted', 'رُفع أسبوع ' || c.name, 'فرع ' || b.name || '، أسبوع 28 نوفمبر',
              '#/report/week/' || c.id || '/2026-11-28', 'week:' || s.id || ':1', s.submitted_at,
              case when c.id % 3 = 0 then null else s.submitted_at + interval '1 day' end
         from week_submissions s join circles c on c.id = s.circle_id join branches b on b.id = c.branch_id
        where s.week_start = '2026-11-28'`, [mgr!.id]);

    // أكتوبر: اعتمدته المديرة (لقطة مجمّدة، ADR-0010). ونوفمبر ينتظر اعتمادها كله (R21)
    for (const c of circles) {
      const circle = (await q.query<CircleRow>(
        `select c.id, c.branch_id, c.teacher_id, c.name, c.gender, c.meeting_days, c.status,
                b.name as branch_name, t.full_name as teacher_name
           from circles c join branches b on b.id = c.branch_id join teachers t on t.id = c.teacher_id where c.id = $1`, [c.id]))[0]!;
      const snapshot = await computeMonthly(q, circle, "2026-10");
      await q.query(
        `insert into monthly_reports (circle_id, month, status, manager_approved_by, manager_approved_at, snapshot)
         values ($1, '2026-10', 'approved', $2, timestamptz '2026-11-03 12:00+03', $3)`,
        [c.id, mgr!.id, JSON.stringify(snapshot)]);
    }
    return { submissions: ids.length, records: cols.sub!.length };
  });
}
