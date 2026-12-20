import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/main/app";
import { hashPassword } from "../src/modules/identity/index";
import { createPgliteDb } from "../src/shared/db/pglite";
import { migrate } from "../src/shared/db/migrate";
import { seed } from "../src/seed/seed";
import type { Bootstrap, WeekCommand } from "@alshifa/domain";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const NOW = new Date("2026-12-05T08:00:00Z");
const DATE = "2026-12-05";
let db: Db, app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

const login = async (username: string) => {
  const res = await app.request("/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: PASSWORD }),
  });
  tokens[username] = ((await res.json()) as { token: string }).token;
};

const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() as any };
};

const uuid = () => crypto.randomUUID();

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 2, otherPerCircle: 1 });
  const [circle] = await db.query<{ id: number }>(
    "select c.id from circles c join branches b on b.id = c.branch_id where b.name = 'عناقب' order by c.id limit 1",
  );
  const passwordHash = await hashPassword(PASSWORD);
  const [teacher] = await db.query<{ id: number }>(
    `insert into users (username, display_name, role, password_hash)
     values ('teacher.daily', 'معلم التجربة', 'teacher', $1) returning id`,
    [passwordHash],
  );
  await db.query("insert into user_circles (user_id, circle_id) values ($1, $2)", [teacher!.id, circle!.id]);
  app = createApp(db, { allowedOrigins: [], now: () => NOW });
  for (const username of ["admin", "manager", "sup.anaqib", "teacher.daily"]) await login(username);
}, 120000);

afterAll(() => db.close());

describe("المتابعة اليومية", () => {
  it("يحفظ حضوراً واحداً لكل طالب في اليوم، ويعيد نتيجة المفتاح نفسه دون تكرار", async () => {
    const [own] = await db.query<{ id: number; student_id: number }>(
      `select c.id, st.id as student_id from circles c join branches b on b.id = c.branch_id
       join students st on st.circle_id = c.id where b.name = 'عناقب' order by c.id, st.id limit 1`,
    );
    const key = uuid();
    const command = {
      idempotencyKey: key, circleId: own!.id, studentId: own!.student_id, date: DATE, status: "present", note: "حضر",
    };
    const [first, duplicate] = await Promise.all([
      call("teacher.daily", "/daily/attendance", "PUT", command),
      call("teacher.daily", "/daily/attendance", "PUT", command),
    ]);
    expect([first.status, duplicate.status]).toEqual([200, 200]);
    expect([first.body.duplicate, duplicate.body.duplicate].sort()).toEqual([false, true]);
    expect(await db.query("select id from daily_attendance where student_id = $1 and attendance_date = $2", [own!.student_id, DATE]))
      .toHaveLength(1);
    expect((await call("teacher.daily", `/daily/${own!.id}/${DATE}`)).body.attendance).toHaveLength(1);
  });

  it("يتحقق من التاريخ والموضع، ويحفظ أنواع التسميع كسجلات مستقلة", async () => {
    const [own] = await db.query<{ id: number; student_id: number }>(
      `select c.id, st.id as student_id from circles c join branches b on b.id = c.branch_id
       join students st on st.circle_id = c.id where b.name = 'عناقب' order by c.id, st.id limit 1`,
    );
    const id = uuid();
    expect((await call("teacher.daily", "/daily/attendance", "PUT", {
      idempotencyKey: uuid(), circleId: own!.id, studentId: own!.student_id, date: "2026-12-06", status: "present",
    })).status).toBe(400);
    expect((await call("teacher.daily", "/daily/attendance", "PUT", {
      idempotencyKey: uuid(), circleId: own!.id, studentId: own!.student_id, date: DATE, status: "absent",
    })).status).toBe(200);
    expect((await call("teacher.daily", "/daily/recitations", "PUT", {
      idempotencyKey: uuid(), id, circleId: own!.id, studentId: own!.student_id, date: DATE,
      typeCode: "new_memorization", range: { unit: "surah", from: 1, to: 2, fromAyah: 0, toAyah: 4 },
    })).status).toBe(400);
    expect((await call("teacher.daily", "/daily/attendance", "PUT", {
      idempotencyKey: uuid(), circleId: own!.id, studentId: own!.student_id, date: DATE, status: "present",
    })).status).toBe(200);
    const command = {
      idempotencyKey: uuid(), id, circleId: own!.id, studentId: own!.student_id, date: DATE,
      typeCode: "new_memorization", range: { unit: "surah", from: 1, to: 1, fromAyah: 2, toAyah: 4 },
      grade: null, note: "تقدم جيد",
    };
    const first = await call("teacher.daily", "/daily/recitations", "PUT", command);
    const replay = await call("teacher.daily", "/daily/recitations", "PUT", command);
    expect(first).toMatchObject({ status: 200, body: { duplicate: false } });
    expect(replay).toMatchObject({ status: 200, body: { duplicate: true } });
    expect((await db.query("select id from daily_recitations where student_id = $1 and recitation_date = $2", [own!.student_id, DATE]))
      .map((row) => row.id)).toEqual([id]);
    expect((await call("teacher.daily", `/daily/${own!.id}/${DATE}`)).body.recitations[0].range)
      .toEqual(command.range);
    expect((await call("teacher.daily", "/daily/attendance", "PUT", {
      idempotencyKey: uuid(), circleId: own!.id, studentId: own!.student_id, date: DATE, status: "absent",
    })).status).toBe(409);
  });

  it("يرفض ملخصاً أسبوعياً يخالف سجلات الأيام المكتملة", async () => {
    const boot = (await call("teacher.daily", "/sync/bootstrap")).body as Bootstrap;
    const circle = boot.circles[0]!;
    const students = boot.students.filter((student) => student.circleId === circle.id);
    const weekStart = "2026-11-28";
    const dailyCounts = new Map<number, { absent: number; excused: number }>();
    for (let day = 0; day < circle.meetingDays; day++) {
      const date = new Date(Date.parse(`${weekStart}T00:00:00Z`) + day * 86_400_000).toISOString().slice(0, 10);
      for (const [index, student] of students.entries()) {
        const status = index === 0 && day === 0 ? "absent"
          : index === 0 && day === 1 ? "excused"
            : "present";
        const counts = dailyCounts.get(student.id) ?? { absent: 0, excused: 0 };
        if (status === "absent") counts.absent++;
        if (status === "excused") counts.excused++;
        dailyCounts.set(student.id, counts);
        const saved = await call("teacher.daily", "/daily/attendance", "PUT", {
          idempotencyKey: uuid(), circleId: circle.id, studentId: student.id, date, status, note: "",
        });
        expect(saved.status).toBe(200);
      }
    }
    const command: WeekCommand = {
      idempotencyKey: uuid(), circleId: circle.id, weekStart, meetingDays: circle.meetingDays,
      records: students.map((student) => ({
        studentId: student.id,
        absenceDays: dailyCounts.get(student.id)!.absent,
        excuseDays: dailyCounts.get(student.id)!.excused,
        hifz: { unit: "surah", from: 1, to: 1 },
        review: null,
        grade: boot.grades[0]!.code,
        note: "",
        regressionConfirmed: true,
      })),
    };
    const mismatch = { ...command, idempotencyKey: uuid(), records: command.records.map((record, i) =>
      i === 0 ? { ...record, absenceDays: record.absenceDays === 0 ? 1 : 0 } : record) };
    expect((await call("teacher.daily", "/weeks", "PUT", mismatch)).status).toBe(422);
    expect((await call("teacher.daily", "/weeks", "PUT", command)).status).toBe(200);
  });

  it("يقيد المعلم بحلقته ويقصر إدارة الأنواع على إعدادات مسؤول النظام", async () => {
    const [outside] = await db.query<{ id: number; student_id: number }>(
      `select c.id, st.id as student_id from circles c join branches b on b.id = c.branch_id
       join students st on st.circle_id = c.id where b.name = 'ضية' order by c.id, st.id limit 1`,
    );
    expect((await call("teacher.daily", `/daily/${outside!.id}/${DATE}`)).status).toBe(403);
    expect((await call("teacher.daily", "/daily/recitation-types")).body.items).toHaveLength(2);
    expect((await call("teacher.daily", "/admin/daily/recitation-types")).status).toBe(403);
    expect((await call("teacher.daily", "/admin/daily/recitation-types", "PUT", { items: [] })).status).toBe(403);
    const listed = await call("admin", "/admin/daily/recitation-types");
    expect(listed.status).toBe(200);
    const types = listed.body.items.map((type: { code: string; label: string; isActive: boolean }) =>
      type.code === "review" ? { ...type, isActive: false } : type);
    types.push({ code: "custom_revision", label: "تسميع مخصص", isActive: true });
    expect((await call("admin", "/admin/daily/recitation-types", "PUT", { items: types })).status).toBe(200);
    const teacherTypes = (await call("teacher.daily", "/daily/recitation-types")).body.items;
    expect(teacherTypes.some((type: { code: string }) => type.code === "custom_revision")).toBe(true);
    expect(teacherTypes.some((type: { code: string }) => type.code === "review")).toBe(false);
    expect((await call("manager", "/admin/daily/recitation-types")).status).toBe(403);
    expect((await call("teacher.daily", "/daily/attendance", "PUT", {
      idempotencyKey: uuid(), circleId: outside!.id, studentId: outside!.student_id, date: DATE, status: "present",
    })).status).toBe(403);
  });

  it("لا تعيد التهيئة بذر قاعدة تحوي بيانات", async () => {
    const before = await db.query<{ users: number; students: number }>(
      "select (select count(*)::int from users) as users, (select count(*)::int from students) as students",
    );
    await expect(seed(db, { password: PASSWORD })).rejects.toThrow("القاعدة فيها بيانات");
    const after = await db.query<{ users: number; students: number }>(
      "select (select count(*)::int from users) as users, (select count(*)::int from students) as students",
    );
    expect(after).toEqual(before);
  });
});
