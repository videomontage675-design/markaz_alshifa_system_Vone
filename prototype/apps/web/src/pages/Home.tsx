// الشاشة الأولى بحسب الدور. في م0: النطاق فقط (الفروع والحلقات وعدد الطلاب).
// الأسبوع والرفع والنجمة الممتلئة تأتي في م1.
import { isCounted, ROLE_LABELS } from "@alshifa/domain";
import type { Bootstrap, User } from "../lib/api";
import { Star } from "../components/Star";
import { circlesPhrase } from "../lib/format";

const count = (b: Bootstrap, circleId: number) =>
  b.students.filter((s) => s.circleId === circleId && isCounted(s.status)).length;

export function Home({ user, data }: { user: User; data: Bootstrap }) {
  return user.role === "supervisor" ? <SupervisorHome user={user} data={data} /> : <BranchesOverview user={user} data={data} />;
}

function SupervisorHome({ user, data }: { user: User; data: Bootstrap }) {
  const teacher = (id: number) => data.teachers.find((t) => t.id === id)?.fullName ?? "";
  return (
    <>
      <header className="page-head">
        <h1>حلقاتي</h1>
        <p>{user.displayName}</p>
      </header>
      {data.branches.map((b) => {
        const circles = data.circles.filter((c) => c.branchId === b.id);
        return (
          <section key={b.id} className="group" aria-labelledby={`b-${b.id}`}>
            <h2 id={`b-${b.id}`} className="group-title">فرع {b.name}</h2>
            {circles.length === 0 ? (
              <p className="sub">لا حلقات في هذا الفرع بعد. يضيفها مسؤول النظام من الإعدادات.</p>
            ) : (
              <ul className="rows">
                {circles.map((c) => (
                  <li key={c.id} className="row">
                    <Star state="pending" />
                    <div>
                      <div className="title">{c.name}</div>
                      <div className="sub">{teacher(c.teacherId)}، <span className="num">{count(data, c.id)}</span> {c.gender === "female" ? "طالبة" : "طالباً"}</div>
                    </div>
                    <span className="state">لم ترفع</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}

function BranchesOverview({ user, data }: { user: User; data: Bootstrap }) {
  return (
    <>
      <header className="page-head">
        <h1>لوحة الفروع</h1>
        <p>{ROLE_LABELS[user.role]}</p>
      </header>
      <div className="branches">
        {data.branches.map((b) => {
          const circles = data.circles.filter((c) => c.branchId === b.id);
          const students = circles.reduce((n, c) => n + count(data, c.id), 0);
          return (
            <article key={b.id} className="branch" aria-label={`فرع ${b.name}`}>
              <h3>{b.name}</h3>
              <div className="figure num">{students}</div>
              <div className="caption">طالب وطالبة في {circlesPhrase(circles.length)}</div>
            </article>
          );
        })}
      </div>
    </>
  );
}
