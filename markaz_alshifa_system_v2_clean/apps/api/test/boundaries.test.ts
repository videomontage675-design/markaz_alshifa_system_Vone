// حدود الوحدات (ADR-0016) ونقاط التوسع (ADR-0017): فحوص لياقة معمارية تقرأ الشيفرة نصاً، فلا تحتاج قاعدة بيانات.
// الجديد عن النسخة الأولى: وحدة الملف تُعرف من مجلده (modules/<وحدة>/...)، فلا خريطة FILES تُحدَّث يدوياً،
// وأُضيفت فحوص تمنع عودة نقاط الاختناق الأربع (فحص الدور بالاسم، الإشعار من وحدة أعمال، أعمدة الموضع خارج محوّلها).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const API = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(API, "src");
const ROOT = join(API, "..", "..");
const MIGRATIONS = join(ROOT, "db", "migrations");
const DOMAIN = join(ROOT, "packages", "domain", "src");
const WEB = join(ROOT, "apps", "web", "src");

const MODULES = ["identity", "access", "organization", "students", "weekly", "daily", "monthly", "notifications", "insights", "monitoring"] as const;
type Module = (typeof MODULES)[number];

/** خريطة الملكية: من يكتب في كل جدول. */
const OWNERS: Record<string, Module | "tooling"> = {
  users: "identity", sessions: "identity",
  roles: "access", role_permissions: "access", user_permissions: "access", user_branches: "access", user_circles: "access",
  branches: "organization", teachers: "organization", circles: "organization", grade_scale: "organization", settings: "organization",
  students: "students", student_transfers: "students", memorization_paths: "students", student_memorization_paths: "students",
  week_submissions: "weekly", weekly_records: "weekly", processed_commands: "weekly", week_edit_requests: "weekly",
  daily_recitation_types: "daily", daily_attendance: "daily", daily_recitations: "daily", daily_processed_commands: "daily",
  monthly_reports: "monthly",
  notifications: "notifications", push_subscriptions: "notifications",
  notification_channel_prefs: "notifications", notification_deliveries: "notifications",
  announcements: "notifications",
  ops_events: "monitoring",
  // بيانات مرجعية يكتبها الترحيل وحده (وحدات الموضع: سجلها في packages/domain/src/units.ts)
  position_units: "tooling",
  schema_migrations: "tooling",
  // audit_log مشترك للإضافة فقط: تضيف إليه كل وحدة، ولا تعدّله أي وحدة
  audit_log: "tooling",
};

/** أدوات السطر (البذر، الترحيل، مسح التجربة): تكتب حيث تشاء، ولا يستوردها التطبيق. */
const TOOLING = ["scripts/", "seed/", "ops/", "shared/db/migrate.ts"];
const NEVER_IMPORTED = ["scripts/", "seed/", "ops/"];

// ─── قراءة الشيفرة ─────────────────────────────────────────────────
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});
const rel = (p: string, base = SRC) => relative(base, p).split(sep).join("/");
const code = (p: string) => readFileSync(p, "utf8");
const isTooling = (f: string) => TOOLING.some((t) => f.startsWith(t));
const moduleOf = (f: string): Module | null => (f.match(/^modules\/([^/]+)\//)?.[1] as Module | undefined) ?? null;
const layerOf = (f: string) => f.match(/^modules\/[^/]+\/([^/]+)\//)?.[1] ?? null;

const TABLES = [...new Set(readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"))
  .flatMap((f) => [...code(join(MIGRATIONS, f)).matchAll(/create table\s+(?:if not exists\s+)?([a-z_]+)/gi)].map((m) => m[1]!.toLowerCase()))),
  "schema_migrations"]
  // جداول حُذفت في ترحيل لاحق
  .filter((t) => ![...readdirSync(MIGRATIONS)].some((f) => new RegExp(`drop table\\s+${t}\\b`, "i").test(code(join(MIGRATIONS, f)))));

function writes(src: string): { op: string; table: string }[] {
  const out: { op: string; table: string }[] = [];
  for (const m of src.matchAll(/\b(insert\s+into|update|delete\s+from|truncate)\s+(?:table\s+)?(?:public\.)?"?([a-z_]+)"?/gi)) {
    const table = m[2]!.toLowerCase();
    if (TABLES.includes(table)) out.push({ op: m[1]!.toLowerCase().split(/\s+/)[0]!, table });
  }
  return out;
}

const APP_FILES = walk(SRC).map((p) => rel(p)).filter((f) => !isTooling(f));
const imports = (p: string) => [...code(p).matchAll(/^\s*(import|export)\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)]
  .map((m) => ({ spec: m[3]!, typeOnly: Boolean(m[2]) }));
/** مسار الملف المستورد نسبة إلى src، أو null لمكتبة خارجية. */
const target = (f: string, spec: string) => (spec.startsWith(".") ? rel(join(SRC, dirname(f), spec)) : null);

// ─── الملكية ───────────────────────────────────────────────────────
describe("ملكية الجداول", () => {
  it("لكل جدول في الترحيلات مالك واحد، ولا مالك لجدول غير موجود", () => {
    expect(TABLES.filter((t) => !(t in OWNERS)), "جدول جديد: أضفه إلى OWNERS").toEqual([]);
    expect(Object.keys(OWNERS).filter((t) => !TABLES.includes(t))).toEqual([]);
  });

  it("كل ملف تطبيق في وحدة، أو في الطبقات المشتركة المعروفة", () => {
    const stray = APP_FILES.filter((f) => !moduleOf(f) && !/^(main|shared|contracts)\//.test(f));
    expect(stray, "ملف خارج modules/<وحدة>/ وmain/ وshared/ وcontracts/").toEqual([]);
    const unknown = APP_FILES.map(moduleOf).filter((m): m is Module => m !== null && !MODULES.includes(m));
    expect([...new Set(unknown)], "وحدة جديدة: أضفها إلى MODULES وOWNERS").toEqual([]);
  });

  it("لا تكتب وحدة في جدول لا تملكه، ولا تكتب الطبقات المشتركة في أي جدول", () => {
    const bad = APP_FILES.flatMap((file) => writes(code(join(SRC, file))).flatMap(({ op, table }) => {
      if (table === "audit_log") return op === "insert" ? [] : [`${file} → ${table}: ${op} على سجل العمليات`];
      return OWNERS[table] === moduleOf(file) ? [] : [`${file} → ${table}: يملكه ${OWNERS[table]}`];
    }));
    expect(bad, "اطلب التغيير من الوحدة المالكة بدالة من index.ts").toEqual([]);
  });

  it("وحدة القراءة لا تكتب شيئاً", () => {
    const mine = APP_FILES.filter((f) => moduleOf(f) === "insights");
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.flatMap((f) => writes(code(join(SRC, f))).filter((w) => w.table !== "audit_log").map((w) => `${f} → ${w.table}`))).toEqual([]);
  });

  it("الفحص نفسه يرى الكتابات (حتى لا ينجح لأنه أعمى)", () => {
    expect(writes("insert into students (x) values ($1)")).toEqual([{ op: "insert", table: "students" }]);
    expect(writes("on conflict (circle_id, month) do update set status = 'approved'")).toEqual([]);
    expect(TABLES).toContain("user_branches");
    expect(TABLES).not.toContain("supervisor_branches");
  });
});

// ─── اتجاه الاستيراد ───────────────────────────────────────────────
describe("اتجاه الاستيراد", () => {
  it("لا تستورد وحدة من داخل وحدة أخرى إلا عبر index.ts (ADR-0016، الخطوة 5)", () => {
    const bad = APP_FILES.flatMap((f) => imports(join(SRC, f)).flatMap(({ spec }) => {
      const t = target(f, spec);
      const to = t && moduleOf(t);
      return to && to !== moduleOf(f) && t !== `modules/${to}/index` ? [`${f}: ${spec}`] : [];
    }));
    expect(bad).toEqual([]);
  });

  it("الطبقات داخل الوحدة: التطبيق والبنية لا يعرفان HTTP", () => {
    const bad = APP_FILES.filter((f) => ["application", "infrastructure"].includes(layerOf(f) ?? ""))
      .flatMap((f) => imports(join(SRC, f)).filter(({ spec }) => /\/http\//.test(target(f, spec) ?? "") || spec === "hono")
        .map(({ spec }) => `${f}: ${spec}`));
    expect(bad).toEqual([]);
  });

  it("الطبقات المشتركة والعقود لا تعتمد على أي وحدة", () => {
    const bad = APP_FILES.filter((f) => /^(shared|contracts)\//.test(f))
      .flatMap((f) => imports(join(SRC, f)).filter(({ spec }) => moduleOf(target(f, spec) ?? "")).map(({ spec }) => `${f}: ${spec}`));
    expect(bad).toEqual([]);
  });

  it("حزمة القواعد لا تعتمد على شيء خارجها", () => {
    const bad = walk(DOMAIN).flatMap((p) => imports(p).filter((i) => !i.spec.startsWith("./")).map((i) => `${rel(p, DOMAIN)}: ${i.spec}`));
    expect(bad).toEqual([]);
  });

  it("لا دوائر استيراد في حزمة القواعد", () => {
    const files = walk(DOMAIN).map((p) => rel(p, DOMAIN));
    const graph = new Map(files.map((f) => [f, imports(join(DOMAIN, f)).filter((i) => !i.typeOnly && i.spec.startsWith("./"))
      .map((i) => `${i.spec.slice(2)}.ts`).filter((x) => files.includes(x))]));
    const cycles: string[] = [];
    const state = new Map<string, "open" | "done">();
    const visit = (f: string, path: string[]) => {
      state.set(f, "open");
      for (const n of graph.get(f) ?? []) {
        if (state.get(n) === "open") cycles.push([...path.slice(path.indexOf(n)), n].join(" → "));
        else if (!state.has(n)) visit(n, [...path, n]);
      }
      state.set(f, "done");
    };
    for (const f of files) if (!state.has(f)) visit(f, [f]);
    expect(cycles).toEqual([]);
  });

  it("الشاشات لا تستورد من الخادم، والخادم لا يستورد من الشاشات", () => {
    const web = walk(WEB).flatMap((p) => imports(p).filter((i) => /apps\/api|\.\.\/\.\.\/\.\.\/api/.test(i.spec)).map((i) => `${rel(p, WEB)}: ${i.spec}`));
    const api = walk(SRC).flatMap((p) => imports(p).filter((i) => /apps\/web|\/web\//.test(i.spec)).map((i) => `${rel(p)}: ${i.spec}`));
    expect([...web, ...api]).toEqual([]);
  });

  it("التطبيق لا يستورد أدوات السطر", () => {
    const bad = APP_FILES.flatMap((f) => imports(join(SRC, f))
      .filter((i) => NEVER_IMPORTED.some((t) => (target(f, i.spec) ?? "").startsWith(t))).map((i) => `${f}: ${i.spec}`));
    expect(bad).toEqual([]);
  });
});

// ─── نقاط التوسع الأربع (ADR-0017) ─────────────────────────────
describe("نقاط التوسع: لا تعود نقاط الاختناق", () => {
  it("سيناريو 2 و3: لا يُسأل عن الدور بالاسم في الخادم، بل عن إذن (authorize)", () => {
    // مقارنة الدور برمز ثابت (user.role === "manager")، أو SQL يختار بالدور. قراءة حقل role من الطلب ليست فحص صلاحية.
    const pattern = /\brequireRole\b|\.role\s*[!=]==\s*["']|\brole\s*=\s*'(manager|admin|supervisor)'/;
    const bad = APP_FILES.filter((f) => pattern.test(code(join(SRC, f))));
    expect(bad, "اسأل authorize(user, \"<إذن>\") من وحدة access").toEqual([]);
  });

  it("سيناريو 2 و3: ولا في الواجهة (can(user, …) أو مساحة العمل)", () => {
    const bad = walk(WEB).filter((p) => /\.role\s*[!=]==\s*"(manager|admin|supervisor)"/.test(code(p))).map((p) => rel(p, WEB));
    expect(bad).toEqual([]);
  });

  it("سيناريو 1: وحدات الأعمال لا تستدعي الإشعارات، بل تعلن أحداثاً", () => {
    const business: Module[] = ["identity", "access", "organization", "students", "weekly", "monthly"];
    const bad = APP_FILES.filter((f) => business.includes(moduleOf(f)!))
      .flatMap((f) => imports(join(SRC, f)).filter(({ spec }) => moduleOf(target(f, spec) ?? "") === "notifications").map(({ spec }) => `${f}: ${spec}`));
    expect(bad, "استعمل publish({ type: … }) من transaction()").toEqual([]);
  });

  it("سيناريو 1: لا مكتبة قناة أو منصة إلا في محوّلها أو نقطة التجميع", () => {
    const allowed: Record<string, RegExp> = { "web-push": /channels\/web-push\.ts$/, "@vercel/functions": /^main\/vercel\.ts$/ };
    const bad = APP_FILES.flatMap((f) => imports(join(SRC, f)).filter(({ spec }) => spec in allowed && !allowed[spec]!.test(f)).map(({ spec }) => `${f}: ${spec}`));
    expect(bad).toEqual([]);
    expect(APP_FILES.filter((f) => !/^main\//.test(f) && /process\.env[.[]/.test(code(join(SRC, f)))), "process.env في main/config.ts وحده").toEqual([]);
  });

  it("سيناريو 4: أعمدة الموضع لا تُكتب إلا في محوّلها", () => {
    const pattern = /\b(hifz|review|initial_hifz)_(unit|from|to)\b/;
    const bad = APP_FILES.filter((f) => f !== "shared/persistence/positions.ts" && pattern.test(code(join(SRC, f))));
    expect(bad, "استعمل positionSelect/readPosition/positionValues").toEqual([]);
  });

  it("سيناريو 4: وحدات الموضع لا تُكتب أسماؤها ولا حدودها في الخادم", () => {
    const pattern = /unit\s*[!=]==\s*"(surah|juz)"|\b(114|30)\s*:\s*0\b/;
    expect(APP_FILES.filter((f) => pattern.test(code(join(SRC, f)))), "اسأل سجل الوحدات في packages/domain/src/units.ts").toEqual([]);
  });
});

// ─── المسؤولية الواحدة ───────────────────────────────────────────────
const MAX_LINES = 400;

describe("المسؤولية الواحدة", () => {
  it("نقطة التجميع لا تستعلم إلا فحص الصحة", () => {
    const n = (code(join(SRC, "main", "app.ts")).match(/\b(db|q)\.query\s*[<(]|\bone\(\s*(db|q)\b/g) ?? []).length;
    expect(n).toBe(1);
  });

  it(`لا ملف يتجاوز ${MAX_LINES} سطراً`, () => {
    const files = [SRC, DOMAIN, WEB].flatMap(walk);
    const over = files.map((p) => [rel(p, ROOT), code(p).split("\n").length - 1] as const).filter(([, n]) => n > MAX_LINES);
    expect(over.map(([f, n]) => `${f}: ${n}`)).toEqual([]);
  });
});
