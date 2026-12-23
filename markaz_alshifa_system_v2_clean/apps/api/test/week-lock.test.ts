// الإقفال عند الرفع (R16)، وطلب التعديل (R20)، والشهري بلا اعتماد المشرف (R21)، وطلاب الكشف بعد النقل (R3).
import { mkdtemp, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prefillEntry, weekRoster, type Bootstrap, type WeekCommand } from "@alshifa/domain";
import { createApp } from "../src/main/app";
import { createPgliteDb } from "../src/shared/db/pglite";
import { DEFAULT_MIGRATIONS_DIR, migrate } from "../src/shared/db/migrate";
import { seed, seedHistory } from "../src/seed/seed";
import type { Db } from "../src/shared/db/db";

const PASSWORD = "test-password-1";
const WEEK = "2026-12-05";
let db: Db;
let app: ReturnType<typeof createApp>;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seed(db, { password: PASSWORD, anaqibPerCircle: 6, otherPerCircle: 3 });
  await seedHistory(db);
  app = createApp(db, { allowedOrigins: [], now: () => new Date("2026-12-05T08:00:00Z") });
  for (const u of ["manager", "admin", "sup.anaqib", "sup.dhayah"]) {
    const r = await app.request("/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u, password: PASSWORD }),
    });
    tokens[u] = ((await r.json()) as { token: string }).token;
  }
}, 60000);
afterAll(() => db.close());

const call = async (user: string, path: string, method = "GET", body?: unknown) => {
  const res = await app.request(path, {
    method, headers: { Authorization: `Bearer ${tokens[user]}`, "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};
const SUP = "sup.anaqib";
const boot = async (user = SUP) => (await call(user, "/sync/bootstrap")).body as Bootstrap;

/** الأمر كما يُعدّه الجوال: طلاب الكشف بالقاعدة المشتركة، وبالأسبوع المتوقع لكل طالب. */
function command(b: Bootstrap, circleId: number, week = WEEK): WeekCommand {
  const sub = b.submissions.find((s) => s.circleId === circleId && s.weekStart === week);
  const current = b.students.filter((s) => s.circleId === circleId && (s.status === "regular" || s.status === "dropout"));
  return {
    idempotencyKey: crypto.randomUUID(), circleId, weekStart: week,
    meetingDays: sub?.meetingDays ?? b.circles.find((c) => c.id === circleId)!.meetingDays,
    records: weekRoster(current, b.records.filter((r) => r.weekStart === week), circleId, Boolean(sub)).map((s) => ({
      studentId: s.id,
      ...prefillEntry(b.records.filter((r) => r.studentId === s.id && r.weekStart < week)
        .sort((x, y) => y.weekStart.localeCompare(x.weekStart))[0], s.direction, s.baseline),
    })),
  };
}
const put = (cmd: WeekCommand, user = SUP) => call(user, "/weeks", "PUT", cmd);
const ask = (circleId: number, week = WEEK, fields: unknown = ["hifz"], user = SUP) =>
  call(user, `/weeks/${circleId}/${week}/edit-request`, "POST", { fields });
const subOf = (b: Bootstrap, circleId: number, week = WEEK) => b.submissions.find((s) => s.circleId === circleId && s.weekStart === week)!;

describe("الإقفال وطلب التعديل", () => {
  let c0: number, c1: number, c2: number;
  beforeAll(async () => { [c0, c1, c2] = (await boot()).circles.map((c) => c.id) as [number, number, number]; });

  it("الكشف يُقفل لحظة رفعه، والرفع الثاني يُرفض برسالة ترشد إلى الطلب", async () => {
    const r = await put(command(await boot(), c0));
    expect(r.status).toBe(200);
    expect(r.body.submission).toMatchObject({ locked: true, editRequest: null });
    const again = await put(command(await boot(), c0));
    expect(again.status).toBe(409);
    expect(again.body.error).toMatchObject({ reason: "WEEK_LOCKED", message: expect.stringMatching(/اطلب تعديله/) });
    expect((await app.request(`/weeks/${c0}/${WEEK}/import`, {
      method: "POST", headers: { Authorization: `Bearer ${tokens[SUP]}` },
      body: (() => { const f = new FormData(); f.append("file", new File(["x"], "w.xlsx")); return f; })(),
    })).status).toBe(409);
  });

  it("الطلب: للمشرف في نطاقه، وبموضع خطأ محدد، ومرة واحدة", async () => {
    expect((await ask(c0, WEEK, [])).status).toBe(400);
    expect((await ask(c0, WEEK, ["name"])).status).toBe(400);
    expect((await ask(c0, WEEK, ["hifz"], "sup.dhayah")).status).toBe(403);
    expect((await ask(c0, WEEK, ["hifz"], "manager")).status).toBe(403);
    expect((await ask(c1)).status).toBe(404); // لم يُرفع بعد
    const r = await ask(c0, WEEK, ["hifz", "attendance", "hifz"]);
    expect(r.status).toBe(200);
    expect(r.body.submission).toMatchObject({ locked: true, editRequest: { status: "pending", fields: ["hifz", "attendance"] } });
    expect((await ask(c0)).status).toBe(409);
    const n = (await call("manager", "/notifications")).body.items[0];
    expect(n).toMatchObject({ kind: "edit_requested", body: expect.stringContaining("الحفظ، الغياب أو العذر") });
  });

  it("الرفض: يبقى الكشف مقفلاً، ويصل المشرف إشعار، وله أن يطلب من جديد", async () => {
    expect((await call(SUP, "/edit-requests")).status).toBe(403);
    const [item] = (await call("manager", "/edit-requests")).body.items;
    expect(item).toMatchObject({ circleId: c0, weekStart: WEEK, branchName: "عناقب", fields: ["hifz", "attendance"] });
    expect((await call(SUP, `/edit-requests/${item.id}/decide`, "POST", { allow: true })).status).toBe(403);
    expect((await call("manager", `/edit-requests/${item.id}/decide`, "POST", {})).status).toBe(400);
    expect((await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: false })).status).toBe(200);
    expect((await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: true })).status).toBe(409); // سبق الرد
    expect(subOf(await boot(), c0)).toMatchObject({ locked: true, editRequest: { status: "denied" } });
    expect((await call(SUP, "/notifications")).body.items[0].kind).toBe("edit_denied");
    expect((await put(command(await boot(), c0))).status).toBe(409);
  });

  it("الموافقة تفتح الكشف لرفعة واحدة، ثم يُقفل، وكل خطوة مسجّلة", async () => {
    await ask(c0, WEEK, ["grade"]);
    const [item] = (await call("manager", "/edit-requests")).body.items;
    await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: true });
    expect(subOf(await boot(), c0)).toMatchObject({ locked: false, editRequest: { status: "allowed" } });
    expect((await call(SUP, "/notifications")).body.items[0]).toMatchObject({ kind: "edit_allowed", link: `#/week/${c0}/${WEEK}` });
    expect((await ask(c0)).status).toBe(409); // مفتوح أصلاً
    const cmd = command(await boot(), c0);
    cmd.records[0] = { ...cmd.records[0]!, grade: "average" };
    const r = await put(cmd);
    expect(r.body.submission).toMatchObject({ revision: 2, locked: true, editRequest: null });
    expect(r.body.records.find((x: any) => x.studentId === cmd.records[0]!.studentId).grade).toBe("average");
    expect((await put({ ...cmd, idempotencyKey: crypto.randomUUID() })).status).toBe(409);
    expect((await put(cmd)).body.duplicate).toBe(true); // إعادة إرسال الأمر نفسه تعيد نتيجته ولو أُقفل
    const log = await db.query<{ action: string }>("select action from audit_log where action like 'week_edit_%' order by id");
    expect(log.map((l) => l.action)).toEqual(["week_edit_request", "week_edit_deny", "week_edit_request", "week_edit_allow"]);
  });

  it("الأمر نفسه إن وصل مرتين معاً يُنفَّذ مرة واحدة", async () => {
    const cmd = command(await boot(), c1);
    const [a, b] = await Promise.all([put(cmd), put(cmd)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect([a.body.duplicate, b.body.duplicate].sort()).toEqual([false, true]);
  });

  it("[مؤجل] أسبوع من شهر معتمد لا يُطلب تعديله", async () => {
    const r = await ask(c0, "2026-10-31");
    expect(r.status).toBe(409);
    expect(r.body.error.message).toMatch(/اعتُمد تقرير هذا الشهر/);
  });

  it("كشف أقدم من 4 أسابيع: حين يُفتح تصل سجلاته وما قبلها إلى جهاز المشرف", async () => {
    const old = "2026-11-07";
    await db.query("update monthly_reports set status = 'draft' where month = '2026-11'");
    const has = (b: Bootstrap, w: string) => b.records.some((r) => r.circleId === c0 && r.weekStart === w);
    expect(has(await boot(), old)).toBe(false);
    await ask(c0, old);
    const [item] = (await call("manager", "/edit-requests")).body.items;
    await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: true });
    const b = await boot();
    expect(has(b, old)).toBe(true);
    expect(has(b, "2026-10-31")).toBe(true); // للمقارنة والتوقع
    expect((await put(command(b, c0, old))).status).toBe(200);
  });

  describe("النقل بين الحلقات (R3)", () => {
    it("من رُفع أسبوعه ثم نُقل: لا يُطلب في كشف حلقته الجديدة، ولا يضيع سجله عند تعديل القديمة", async () => {
      const st = (await boot()).students.find((s) => s.circleId === c1 && s.status === "regular")!;
      expect((await call(SUP, `/students/${st.id}/transfer`, "POST", { toCircleId: c2 })).status).toBe(200);
      const b = await boot();
      const fresh = command(b, c2);
      expect(fresh.records.some((r) => r.studentId === st.id)).toBe(false);
      expect((await put(fresh)).status).toBe(200);

      await ask(c1);
      const [item] = (await call("manager", "/edit-requests")).body.items;
      await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: true });
      const edit = command(await boot(), c1);
      expect(edit.records.some((r) => r.studentId === st.id)).toBe(false);
      expect((await put(edit)).status).toBe(200);
      const kept = await db.query<{ circle_id: number }>(
        "select s.circle_id from weekly_records r join week_submissions s on s.id = r.submission_id where r.student_id = $1 and r.week_start = $2", [st.id, WEEK]);
      expect(kept).toEqual([{ circle_id: c1 }]);
    });
    it("طالب أُضيف بعد الرفع لا يُطلب في تعديل الكشف", async () => {
      await call(SUP, "/students", "POST", { circleId: c2, fullName: "طالب جديد بعد الرفع", direction: "backward", baseline: { unit: "surah", from: 110, to: 114 } });
      await ask(c2);
      const [item] = (await call("manager", "/edit-requests")).body.items;
      await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: true });
      expect((await put(command(await boot(), c2))).status).toBe(200);
    });
  });
});

describe("التقرير الشهري (R21)", () => {
  const M = "2026-11";
  let circleId: number;
  beforeAll(async () => { circleId = (await boot()).circles[3]!.id; });
  const month = (user: string, action: string, body?: unknown, m = M) => call(user, `/monthly/${circleId}/${m}/${action}`, "POST", body ?? {});

  it("المشرف لا يعتمد ولا يعيد، وشهر بلا أسابيع لا يُعتمد", async () => {
    expect((await month(SUP, "approve")).status).toBe(403);
    expect((await month(SUP, "return", { note: "x" })).status).toBe(403);
    expect((await month("manager", "approve", {}, "2026-08")).status).toBe(409);
  });
  it("لا يُعتمد شهر فيه طلب تعديل لم ينتهِ", async () => {
    await ask(circleId, "2026-11-28");
    const r = await month("manager", "approve");
    expect(r.status).toBe(409);
    expect(r.body.error.message).toContain("أسبوع 28/11/2026");
    const [item] = (await call("manager", "/edit-requests")).body.items;
    await call("manager", `/edit-requests/${item.id}/decide`, "POST", { allow: true });
    expect((await month("manager", "approve")).status).toBe(409); // سُمح به ولم يُرفع بعد
    expect((await put(command(await boot(), circleId, "2026-11-28"))).status).toBe(200);
  });
  it("المديرة تعيده، فيصحح المشرف ويعود إلى انتظارها، ثم تعتمده مباشرة ويُقفل", async () => {
    expect((await month("manager", "return", { note: "راجع الأسبوع الأخير" })).body.status).toBe("returned");
    expect(subOf(await boot(), circleId, "2026-11-28").locked).toBe(false);
    expect((await put(command(await boot(), circleId, "2026-11-28"))).status).toBe(200);
    expect((await call("manager", `/monthly/${circleId}/${M}`)).body.status).toBe("draft");
    expect(subOf(await boot(), circleId, "2026-11-21").locked).toBe(false); // له أن يصحح غيره
    expect((await month("manager", "approve")).body).toMatchObject({ status: "approved", frozen: true });
    expect((await boot()).submissions.filter((s) => s.circleId === circleId).every((s) => s.locked)).toBe(true);
    expect((await month("manager", "approve")).status).toBe(409);
    expect((await put(command(await boot(), circleId, "2026-11-28"))).body.error.reason).toBe("WEEK_MONTH_APPROVED");
  });
});

describe("ترحيل قاعدة فيها بيانات (0003)", () => {
  it("يُقفل ما رُفع عدا شهراً أُعيد، ويحوّل ما اعتمده المشرف، ولا يفقد سجلاً", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mig-"));
    const old = await createPgliteDb();
    try {
      for (const f of ["0001_core.sql", "0002_weeks_reports_notifications.sql"]) await copyFile(join(DEFAULT_MIGRATIONS_DIR, f), join(dir, f));
      await migrate(old, dir);
      await seed(old, { password: PASSWORD, anaqibPerCircle: 2, otherPerCircle: 2 });
      const [c] = await old.query<{ id: number }>("select id from circles order by id limit 1");
      const [u] = await old.query<{ id: number }>("select id from users where role = 'supervisor' limit 1");
      for (const w of ["2026-10-31", "2026-11-07"]) {
        await old.query(
          `insert into week_submissions (circle_id, week_start, meeting_days, idempotency_key, submitted_by) values ($1, $2, 4, gen_random_uuid(), $3)`, [c!.id, w, u!.id]);
      }
      await old.query(
        `insert into monthly_reports (circle_id, month, status, supervisor_approved_by, supervisor_approved_at, return_note)
         values ($1, '2026-10', 'returned', $2, now(), 'x'), ($1, '2026-11', 'supervisor_approved', $2, now(), null)`, [c!.id, u!.id]);
      const links = await old.query("select user_id, branch_id from supervisor_branches order by user_id, branch_id");
      const before = await old.query<{ users: number; branches: number; circles: number; students: number; submissions: number }>(
        `select (select count(*)::int from users) as users, (select count(*)::int from branches) as branches,
                (select count(*)::int from circles) as circles, (select count(*)::int from students) as students,
                (select count(*)::int from week_submissions) as submissions`,
      );
      expect(await migrate(old)).toEqual(["0003_week_lock_edit_requests.sql", "0004_status_since_reminders.sql", "0005_close_public_access.sql", "0006_one_supervisor_per_branch.sql", "0007_ayah_ranges.sql", "0008_branch_launch.sql",
        "0009_roles_permissions.sql", "0010_position_units.sql", "0011_notification_channels.sql", "0012_announcements.sql",
        "0013_teacher_circle_scope.sql", "0014_teacher_onboarding_paths.sql", "0015_password_change_setting.sql", "0016_daily_attendance.sql", "0017_grades_and_recitation_types.sql", "0018_ops_events.sql"]);
      expect(await old.query(
        `select (select count(*)::int from users) as users, (select count(*)::int from branches) as branches,
                (select count(*)::int from circles) as circles, (select count(*)::int from students) as students,
                (select count(*)::int from week_submissions) as submissions`,
      )).toEqual(before);
      // 0009: كل ربط مشرف بفرع انتقل إلى user_branches كما هو
      expect(links.length).toBeGreaterThan(0);
      expect(await old.query("select user_id, branch_id from user_branches order by user_id, branch_id")).toEqual(links);
      // 0008 (R27): الفرع الذي رُفع له يبدأ من أول أسبوع مرفوع، وغيره لم يبدأ بعد
      const live = await old.query<{ live_from: string | null; n: number }>(
        `select b.live_from, count(*)::int as n from branches b group by b.live_from order by b.live_from nulls last`);
      expect(live).toEqual([{ live_from: "2026-10-31", n: 1 }, { live_from: null, n: live.at(-1)!.n }]);
      expect(live.at(-1)!.n).toBeGreaterThan(0);
      expect(await old.query("select week_start, locked_at is not null as locked from week_submissions order by week_start"))
        .toEqual([{ week_start: "2026-10-31", locked: false }, { week_start: "2026-11-07", locked: true }]);
      expect(await old.query("select month, status, supervisor_approved_by as by from monthly_reports order by month"))
        .toEqual([{ month: "2026-10", status: "returned", by: u!.id }, { month: "2026-11", status: "draft", by: u!.id }]);
      expect(await old.query("select code from memorization_paths order by sort_order")).toEqual([
        { code: "mushaf" }, { code: "reverse" }, { code: "juz_baqara" },
      ]);
      expect(await old.query("select code from daily_recitation_types order by sort_order")).toEqual([
        { code: "new_memorization" }, { code: "review" }, { code: "consolidation" }, { code: "new_quarter" },
      ]);
      expect(await old.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public' and tablename in ('memorization_paths', 'student_memorization_paths', 'daily_recitation_types', 'daily_attendance', 'daily_recitations', 'daily_processed_commands') and not rowsecurity",
      )).toEqual([]);
      expect(await old.query<{ must_change_password: boolean }>(
        "select must_change_password from users order by id limit 1",
      )).toEqual([{ must_change_password: false }]);
    } finally {
      await old.close();
      await rm(dir, { recursive: true, force: true });
    }
  }, 60000);
});
