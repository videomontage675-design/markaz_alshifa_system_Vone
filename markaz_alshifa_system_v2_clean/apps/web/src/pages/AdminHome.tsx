// رئيسية مسؤول النظام، بنمط رئيسية المديرة: بطاقة حالة واحدة (جاهزية الفروع)، ثم أرقام المركز،
// ثم «بقي للتجهيز» وكل صف يفتح موضع إصلاحه، ثم الأقسام. متابعة الرفع والإعلانات عمل المديرة فلا تظهر هنا.
import { Praise } from "../components/Praise";
import { useState } from "react";
import { can, type OpsSummary, type UserDTO } from "@alshifa/domain";
import type { User } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { href } from "../lib/router";
import { arCount } from "../lib/insights";
import { branchReadiness, setupGaps, setupRows } from "../lib/setup";
import type { Section } from "../lib/sections";
import { NavIcon } from "../components/Icon";
import { Ring } from "../components/Ring";
import { Tiles } from "../components/Tiles";
import { Notice } from "../components/ui";
import { healthLine } from "../lib/ops";

/** ما يظهر من «بقي للتجهيز» قبل «الكل». */
const FIRST = 4;
/** اسم المعدود بعد الرقم: «3 حلقات»، «18 حلقة». */
const noun = (n: number, few: string, many: string) => (n >= 3 && n <= 10 ? few : many);
const branchesWord = (n: number) => arCount(n, { one: "فرع واحد", two: "فرعان", few: "فروع", many: "فرعاً" });

export function AdminHome({ user }: { user: User }) {
  const { data } = useSync();
  const { data: res, error, staleAt } = useFetch<{ users: UserDTO[] }>("/admin/users");
  const { data: ops } = useFetch<{ summary: OpsSummary }>(can(user, "ops.view") ? "/admin/ops" : null);
  const [all, setAll] = useState(false);
  if (!data) return null;
  const health = ops ? healthLine(ops.summary) : null;
  const users = res?.users ?? null;
  const gaps = users ? setupGaps(data, users) : [];
  const rows = setupRows(data, gaps);
  const { ready, total } = branchReadiness(data, gaps);
  const short = data.branches.filter((b) => b.status === "active" && !ready.includes(b));
  const circles = data.circles.filter((c) => c.status === "active").length;
  const students = data.students.filter((s) => s.status === "regular" || s.status === "dropout").length;
  const sections: Section[] = [
    { key: "roster", path: "roster", label: "الكشوف الأولى", icon: "sheet-up" },
    { key: "monthly", path: "monthly", label: "التقارير", icon: "report" },
    ...(can(user, "access.manage") ? [{ key: "roles", path: "roles", label: "الأدوار", icon: "shield" } as Section] : []),
  ];
  const accounts = users?.filter((u) => u.isActive).length;
  const counts = { roster: gaps.filter((g) => g.section === "roster").length };
  return (
    <div className="home wide-home">
      <Praise />
      <div className="home-main">
        {health && (
          // سطر صحة النظام (المراقبة): يفتح «صحة النظام». أحمر للعطل، وتنبيه للرفض والقفل، وهادئ حين السلامة
          <ul className="decide-rows" aria-label="صحة النظام">
            <li>
              <a className="decide-row" href={href("health")}>
                <span className="decide-icon" data-tone={health.tone}><NavIcon name={health.tone === "ok" ? "check" : "alert"} /></span>
                <span className="decide-text"><b>{health.title}</b><small>صحة النظام · آخر 24 ساعة</small></span>
                <NavIcon name="chev" />
              </a>
            </li>
          </ul>
        )}
        {!users && (error ? <Notice tone="error">تعذّر فحص الجاهزية. {error}</Notice> : <p className="sub" role="status">جارٍ فحص الجاهزية…</p>)}
        {staleAt && <Notice>دون اتصال: آخر بيانات محفوظة.</Notice>}
        {users && (
          <section className="glance-card" aria-labelledby="ready">
            <div className="glance-card-top">
              <span className="week-name">جاهزية الفروع</span>
              {short.length > 0 && <span className="badge" data-tone="warn">ناقص</span>}
            </div>
            <div className="glance-card-row">
              <Ring done={ready.length} of={total} />
              <div>
                <h2 id="ready">{short.length ? `بقي ${short.length === 1 ? "فرع واحد" : short.length === 2 ? "فرعان" : branchesWord(short.length)}` : "الفروع جاهزة"}</h2>
                <p>{short.length ? short.slice(0, 3).map((b) => b.name).join(" · ") + (short.length > 3 ? " · …" : "") : `${total} من ${total}`}</p>
              </div>
            </div>
            <a className="glance-foot" href={href("branches")}><span>الفروع</span><b className="num">{data.branches.length}</b></a>
          </section>
        )}

        <dl className="mr-kpis">
          <div><dd className="num">{circles}</dd><dt>{noun(circles, "حلقات", "حلقة")}</dt></div>
          <div><dd className="num">{students}</dd><dt>{noun(students, "طلاب", "طالباً")}</dt></div>
          <div><dd className="num">{accounts ?? "—"}</dd><dt>{noun(accounts ?? 0, "حسابات", "حساباً")}</dt></div>
        </dl>

        {users && (
          <section className="decisions-list" aria-labelledby="todo">
            <h2 id="todo" className="home-title">بقي للتجهيز {rows.length > 0 && <span className="num count-soft">({rows.length})</span>}</h2>
            {rows.length ? (
              <ul className="decide-rows">
                {(all ? rows : rows.slice(0, FIRST)).map((r) => (
                  <li key={r.id}>
                    <a className="decide-row" href={href(r.path)}>
                      <span className="decide-icon" data-tone={r.tone}><NavIcon name={r.icon} /></span>
                      <span className="decide-text"><b>{r.title}</b>{r.detail && <small>{r.detail}</small>}</span>
                      <span className="badge" data-tone={r.tone === "neutral" ? undefined : "warn"}>{r.action}</span>
                    </a>
                  </li>
                ))}
                {rows.length > FIRST && (
                  <li><button type="button" className="decide-row row-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "أقل" : `الكل (${rows.length})`}</button></li>
                )}
              </ul>
            ) : <p className="all-clear">✓ اكتمل التجهيز</p>}
          </section>
        )}
      </div>

      <Tiles sections={sections} counts={counts} userId={user.id} />
    </div>
  );
}
