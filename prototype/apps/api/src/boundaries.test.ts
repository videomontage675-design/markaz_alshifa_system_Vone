// حدود الوحدات (ADR-0016، الخطوة 1): لكل جدول وحدة واحدة تكتب فيه، والاستيراد يسير في اتجاه واحد.
// الاختبار يقرأ الشيفرة نصاً، فلا يحتاج قاعدة بيانات. المخالفات الحالية مسجلة في KNOWN، ويُحذف كل سطر منها عند إصلاحه.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SRC, "..", "..", "..");
const MIGRATIONS = join(ROOT, "db", "migrations");
const DOMAIN = join(ROOT, "packages", "domain", "src");
const WEB = join(ROOT, "apps", "web", "src");

type Module = "identity" | "organization" | "students" | "weekly" | "monthly" | "notifications" | "insights";

/** خريطة الملكية من ADR-0016: من يكتب في كل جدول. */
const OWNERS: Record<string, Module | "tooling"> = {
  users: "identity", sessions: "identity", supervisor_branches: "identity",
  branches: "organization", teachers: "organization", circles: "organization", grade_scale: "organization", settings: "organization",
  students: "students", student_transfers: "students",
  week_submissions: "weekly", weekly_records: "weekly", processed_commands: "weekly", week_edit_requests: "weekly",
  monthly_reports: "monthly",
  notifications: "notifications", push_subscriptions: "notifications",
  schema_migrations: "tooling",
  // audit_log مشترك للإضافة فقط: تضيف إليه كل وحدة، ولا تعدّله أي وحدة (يُفحص وحده)
  audit_log: "tooling",
};

/**
 * الوحدة التي ينتمي إليها كل ملف من ملفات التطبيق. ملف قد يخدم وحدتين حتى يُقسَّم (الخطوة 5).
 * ملف جديد يجب أن يُضاف هنا، فيُسأل كاتبه: لأي وحدة هو؟
 */
const FILES: Record<string, Module[]> = {
  "app.ts": [], // نقطة التجميع: توجّه الطلبات ولا تكتب في جدول
  "http.ts": [], "config.ts": [], "index.ts": [], "vercel.ts": [],
  "db/db.ts": [], "db/pg.ts": [], "db/pglite.ts": [],
  "auth/password.ts": ["identity"], "auth/sessions.ts": ["identity"],
  "modules/admin.ts": ["identity", "organization"],
  "auth/login.ts": ["identity"],
  "modules/organization.ts": ["organization"],
  "modules/week-data.ts": ["weekly"],
  "modules/monthly.ts": ["monthly"],
  "modules/launch.ts": ["organization"],
  "modules/students.ts": ["students"], "modules/roster.ts": ["students"],
  "modules/weeks.ts": ["weekly"], "modules/edit-requests.ts": ["weekly"],
  "modules/reports.ts": ["monthly", "insights"],
  "modules/notify.ts": ["notifications"],
  "modules/insights.ts": ["insights"], "modules/registry.ts": ["insights"],
  "modules/excel.ts": ["students", "weekly", "insights"],
  "modules/excel-style.ts": ["insights"], "modules/excel-logo.ts": ["insights"],
};

/** أدوات تُشغَّل من السطر (البذر، الترحيل، مسح التجربة): تكتب حيث تشاء، ولا يستوردها التطبيق فلا تدخل حزمته. */
const TOOLING = ["scripts/", "seed/", "ops/", "db/migrate.ts"];

/** مخالفات اليوم، كل واحدة بخطوة إصلاحها في ADR-0016. لا يُضاف إليها؛ يُحذف منها. */
const KNOWN: { file: string; table: string; fix: string }[] = [
  { file: "modules/reports.ts", table: "week_submissions", fix: "إقفال أسابيع الشهر عبر weekly.lockWeeks" },
  { file: "modules/weeks.ts", table: "monthly_reports", fix: "إعادة التقرير إلى مسودة عبر monthly.reopenIfReturned" },
  { file: "modules/weeks.ts", table: "students", fix: "حالة المنقطع عبر students.setStatus" },
];

// ─── قراءة الشيفرة ─────────────────────────────────────────────────

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});
const rel = (p: string, base = SRC) => relative(base, p).split(sep).join("/");
const code = (p: string) => readFileSync(p, "utf8");
const isTooling = (f: string) => TOOLING.some((t) => f.startsWith(t));
/** ما لا يستورده التطبيق أبداً. أداة الترحيل مستثناة: الخادم المحلي يرحّل عند بدئه (index.ts). */
const NEVER_IMPORTED = ["scripts/", "seed/", "ops/"];

const TABLES = [...new Set(readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"))
  .flatMap((f) => [...code(join(MIGRATIONS, f)).matchAll(/create table\s+(?:if not exists\s+)?([a-z_]+)/gi)].map((m) => m[1]!.toLowerCase()))),
  "schema_migrations"]; // ينشئه مشغّل الترحيلات نفسه (db/migrate.ts)

/** الكتابات في ملف: insert/update/delete/truncate على جدول معروف. «do update set» لا يُحسب (اسم الجدول بعده ليس جدولاً). */
function writes(src: string): { op: string; table: string }[] {
  const out: { op: string; table: string }[] = [];
  for (const m of src.matchAll(/\b(insert\s+into|update|delete\s+from|truncate)\s+(?:table\s+)?(?:public\.)?"?([a-z_]+)"?/gi)) {
    const table = m[2]!.toLowerCase();
    if (TABLES.includes(table)) out.push({ op: m[1]!.toLowerCase().split(/\s+/)[0]!, table });
  }
  return out;
}

const APP_FILES = walk(SRC).map((p) => rel(p)).filter((f) => !isTooling(f));
const violations = APP_FILES.flatMap((file) => {
  const mine = FILES[file] ?? [];
  return writes(code(join(SRC, file))).flatMap(({ op, table }) => {
    if (table === "audit_log") return op === "insert" ? [] : [{ file, table, why: `${op} على سجل العمليات، وهو للإضافة فقط` }];
    const owner = OWNERS[table];
    return owner !== undefined && mine.includes(owner as Module) ? [] : [{ file, table, why: `يكتب في جدول تملكه ${owner}` }];
  });
});
const key = (v: { file: string; table: string }) => `${v.file} → ${v.table}`;

// ─── الملكية ───────────────────────────────────────────────────────

describe("ملكية الجداول", () => {
  it("لكل جدول في الترحيلات مالك واحد، ولا مالك لجدول غير موجود", () => {
    expect(TABLES.filter((t) => !(t in OWNERS)), "جدول جديد: أضفه إلى OWNERS").toEqual([]);
    expect(Object.keys(OWNERS).filter((t) => !TABLES.includes(t))).toEqual([]);
  });

  it("كل ملف في التطبيق معروفة وحدته", () => {
    expect(APP_FILES.filter((f) => !(f in FILES)), "ملف جديد: أضفه إلى FILES بوحدته").toEqual([]);
    expect(Object.keys(FILES).filter((f) => !APP_FILES.includes(f)), "ملف حُذف أو نُقل: حدّث FILES").toEqual([]);
  });

  it("لا تكتب وحدة في جدول لا تملكه، إلا المخالفات المعروفة", () => {
    const fresh = violations.filter((v) => !KNOWN.some((k) => key(k) === key(v)));
    expect(fresh.map((v) => `${key(v)}: ${v.why}`), "مخالفة جديدة: اطلب التغيير من الوحدة المالكة بدالة منها").toEqual([]);
  });

  it("المخالفة المعروفة التي أُصلحت تُحذف من KNOWN", () => {
    const fixed = KNOWN.filter((k) => !violations.some((v) => key(v) === key(k)));
    expect(fixed.map(key), "أُصلحت: احذفها من KNOWN").toEqual([]);
  });

  it("وحدة القراءة لا تكتب شيئاً", () => {
    const readOnly = Object.entries(FILES).filter(([, m]) => m.length === 1 && m[0] === "insights").map(([f]) => f);
    expect(readOnly.flatMap((f) => writes(code(join(SRC, f))).map((w) => `${f} → ${w.table}`))).toEqual([]);
  });

  it("الفحص نفسه يرى الكتابات (حتى لا ينجح لأنه أعمى)", () => {
    expect(writes("insert into students (x) values ($1)")).toEqual([{ op: "insert", table: "students" }]);
    expect(writes("update week_submissions set locked_at = now()")).toEqual([{ op: "update", table: "week_submissions" }]);
    expect(writes("on conflict (circle_id, month) do update set status = 'approved'")).toEqual([]);
    expect(writes("delete from notifications where id = $1")).toEqual([{ op: "delete", table: "notifications" }]);
    expect(violations.length).toBeGreaterThanOrEqual(KNOWN.length);
  });
});

// ─── اتجاه الاستيراد ───────────────────────────────────────────────

const imports = (p: string) => [...code(p).matchAll(/^\s*(import|export)\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)]
  .map((m) => ({ spec: m[3]!, typeOnly: Boolean(m[2]) }));

describe("اتجاه الاستيراد", () => {
  it("حزمة القواعد لا تعتمد على شيء خارجها: لا مكتبات ولا Node ولا تطبيق", () => {
    const bad = walk(DOMAIN).flatMap((p) => imports(p).filter((i) => !i.spec.startsWith("./")).map((i) => `${rel(p, DOMAIN)}: ${i.spec}`));
    expect(bad).toEqual([]);
  });

  it("لا دوائر استيراد في حزمة القواعد (الأنواع وحدها تُمحى عند التشغيل فلا تُحسب)", () => {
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

  it("التطبيق لا يستورد أدوات السطر، فلا تدخل حزمته ولا تمس أداءه", () => {
    const bad = APP_FILES.flatMap((f) => imports(join(SRC, f))
      .filter((i) => i.spec.startsWith(".") && NEVER_IMPORTED.some((t) => rel(join(SRC, dirname(f), i.spec)).startsWith(t)))
      .map((i) => `${f}: ${i.spec}`));
    expect(bad).toEqual([]);
  });
});

// ─── المسؤولية الواحدة (فحص 15 ديسمبر 2026) ─────────────────────────
// ما يُفحص آلياً من «لكل ملف سبب واحد للتغيير». كل قائمة هنا حدّ أعلى: ينقص ولا يزيد.

/** ملفات تخدم أكثر من وحدة اليوم، وتُقسَّم في خطوات ADR-0016. لا يُضاف إليها. */
const MULTI_MODULE = ["modules/admin.ts", "modules/reports.ts", "modules/excel.ts"];

/** app.ts يوجّه الطلبات فقط. بقي فيه استدعاء واحد للقاعدة: فحص الصحة (select 1). */
const APP_QUERIES = 1;

/** سقف حجم الملف: ما تجاوزه يجمع غالباً أكثر من مسؤولية. */
const MAX_LINES = 400;
/** ملفات تجاوزته اليوم، وسقف كل منها حجمه الحالي: لا تكبر، وقبل إضافة ميزة إليها يُفصل منها جزء. */
const LARGE: Record<string, number> = {
  // excel.ts وreports.ts: زاد كل منهما سطراً واحداً حين صار استيراده من common.ts استيرادين من مالكَيه (الخطوة 2)، بلا مسؤولية جديدة
  "apps/api/src/modules/excel.ts": 538,
  "apps/web/src/pages/Admin.tsx": 513,
  "apps/web/src/pages/WeekEntry.tsx": 456,
  "apps/web/src/lib/stats.ts": 447,
  "apps/web/src/pages/Reports.tsx": 442,
  "apps/api/src/modules/reports.ts": 428,
};

describe("المسؤولية الواحدة", () => {
  it("كل ملف لوحدة واحدة، إلا الملفات التي تنتظر التقسيم", () => {
    const multi = Object.entries(FILES).filter(([, m]) => m.length > 1).map(([f]) => f);
    expect(multi.filter((f) => !MULTI_MODULE.includes(f)), "ملف يخدم وحدتين: قسّمه، أو اجعله لوحدة واحدة").toEqual([]);
    expect(MULTI_MODULE.filter((f) => !multi.includes(f)), "قُسّم: احذفه من MULTI_MODULE").toEqual([]);
  });

  it("لا استعلام جديد في app.ts", () => {
    // db.query( و db.query<T>( و one(db, …). أما c.req.query فقراءة الطلب لا القاعدة
    const n = (code(join(SRC, "app.ts")).match(/\b(db|q)\.query\s*[<(]|\bone\(\s*(db|q)\b/g) ?? []).length;
    expect(n, n > APP_QUERIES ? "ضع الاستعلام في الوحدة المالكة، واستدعِ دالتها من المسار" : "نقص العدد: أنزل APP_QUERIES إليه").toBe(APP_QUERIES);
  });

  it(`لا ملف يتجاوز ${MAX_LINES} سطراً، ولا يكبر ملف تجاوزه من قبل`, () => {
    const files = [SRC, DOMAIN, WEB].flatMap(walk);
    const sizes = new Map(files.map((p) => [rel(p, ROOT), code(p).split("\n").length - 1]));
    const over = [...sizes].filter(([f, n]) => n > (LARGE[f] ?? MAX_LINES)).map(([f, n]) => `${f}: ${n} (السقف ${LARGE[f] ?? MAX_LINES})`);
    expect(over, "ملف كبير يجمع غالباً أكثر من مسؤولية: افصل منه جزءاً").toEqual([]);
    const shrunk = Object.entries(LARGE).filter(([f, cap]) => (sizes.get(f) ?? 0) < cap).map(([f]) => `${f}: ${sizes.get(f) ?? "حُذف"}`);
    expect(shrunk, "صغر الملف: أنزل سقفه في LARGE، أو احذفه إن صار تحت السقف العام").toEqual([]);
  });
});
