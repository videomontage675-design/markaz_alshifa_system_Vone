// رئيسية مسؤول النظام: ترحيب، ثم جاهزية النظام وما ينقصه، ثم أقسام الإعداد، ثم أعمال سريعة.
// أرقام الحضور والرفع في «المتابعة»: عمله أن يضبط النظام ويصلحه.
import { useState } from "react";
import type { UserDTO } from "@alshifa/domain";
import type { User } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { href } from "../lib/router";
import { studentsWord } from "../lib/format";
import { arCount } from "../lib/insights";
import { adminSections, setupGaps } from "../lib/setup";
import { NavIcon, type IconName } from "../components/Icon";
import { Tiles } from "../components/Tiles";
import { Notice } from "../components/ui";

/** ما يظهر من النقص قبل «اعرض الباقي»: أول الإعداد قد تنقصه عشرات الكشوف. */
const FIRST = 3;

const QUICK: [string, string, IconName][] = [
  ["admin/users/new", "إضافة حساب", "plus"], ["admin/users/password", "تغيير كلمة مرور", "key"],
  ["admin/roster", "رفع كشف حلقة", "table"], ["admin/settings", "تغيير موعد الرفع", "clock"],
];

export function AdminHome({ user }: { user: User }) {
  const { data } = useSync();
  const { data: res, error, staleAt } = useFetch<{ users: UserDTO[] }>("/admin/users");
  const [all, setAll] = useState(false);
  if (!data) return null;
  const users = res?.users ?? null;
  const gaps = users ? setupGaps(data, users) : [];
  const { sections, counts } = adminSections(data, users, gaps);
  const circles = data.circles.filter((c) => c.status === "active").length;
  const students = data.students.filter((s) => s.status === "regular" || s.status === "dropout").length;
  return (
    <div className="home wide-home">
      <header className="greet"><p>السلام عليكم</p><h1>{user.displayName}</h1></header>
      <div className="home-main">
        {!users && (error ? <Notice tone="error">تعذّر فحص جاهزية النظام. {error}</Notice> : <p className="sub" role="status">جارٍ فحص جاهزية النظام…</p>)}
        {staleAt && <Notice>دون اتصال: هذه آخر بيانات محفوظة، والتعديل متاح عند عودة الاتصال.</Notice>}
        {users && (
          <section className="week-card" aria-labelledby="ready">
            <p className="week-name">جاهزية النظام</p>
            <h2 id="ready">{gaps.length ? `ينقصه ${arCount(gaps.length, { one: "أمر واحد", two: "أمران", few: "أمور", many: "أمراً" })}` : "النظام جاهز"}</h2>
            {gaps.length ? (
              <ul className="decisions">
                {(all ? gaps : gaps.slice(0, FIRST)).map((g) => (
                  <li key={g.id}><a href={href(g.path)}><span><b>{g.title}</b><small>{g.detail}</small></span><span className="do">{g.action} ‹</span></a></li>
                ))}
              </ul>
            ) : <p>{arCount(data.branches.filter((b) => b.status === "active").length, { one: "فرع واحد", two: "فرعان", few: "فروع", many: "فرعاً" })}، {arCount(circles, { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" })}، {studentsWord(students)}</p>}
            {gaps.length > FIRST && !all && <button type="button" className="show-rest" onClick={() => setAll(true)}>اعرض الباقي ({gaps.length - FIRST})</button>}
          </section>
        )}
      </div>
      <Tiles sections={sections} counts={counts} userId={user.id} />
      <section className="home-state" aria-labelledby="quick">
        <h2 id="quick" className="home-title">أعمال سريعة</h2>
        <ul className="quick">{QUICK.map(([path, label, icon]) => <li key={path}><a href={href(path)}><NavIcon name={icon} /><span>{label}</span></a></li>)}</ul>
      </section>
    </div>
  );
}
