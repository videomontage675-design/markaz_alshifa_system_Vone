// الشاشة الأولى بحسب الدور: المشرف يرى حلقاته وحالة أسبوعها، والإدارة ترى لوحة الفروع (ق-08).
import { useEffect, useState } from "react";
import { addWeeks, currentWeekStart, deadlineOf, weekLabel, type DashboardDTO } from "@alshifa/domain";
import type { User } from "../lib/api";
import { api, errorText, Offline } from "../lib/api";
import { useSync } from "../lib/sync";
import { draftKeys, loadCached, saveCached } from "../lib/store";
import { Star, type StarState } from "../components/Star";
import { pct, shortStamp, studentsWord } from "../lib/format";
import { href } from "../lib/router";
import { Notice, PageHead } from "../components/ui";

const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function Home({ user }: { user: User }) {
  return user.role === "supervisor" ? <SupervisorHome user={user} /> : <Dashboard user={user} />;
}

function WeekPicker({ value, onChange, weeks }: { value: string; onChange: (w: string) => void; weeks: string[] }) {
  return (
    <div className="week-picker" role="radiogroup" aria-label="الأسبوع">
      {weeks.map((w, i) => (
        <button key={w} type="button" role="radio" aria-checked={w === value} data-on={w === value} onClick={() => onChange(w)}>
          {i === 0 ? "هذا الأسبوع" : i === 1 ? "الأسبوع الماضي" : weekLabel(w)}
        </button>
      ))}
    </div>
  );
}

function SupervisorHome({ user }: { user: User }) {
  const { data, outbox } = useSync();
  const cw = currentWeekStart();
  const weeks = [0, -1, -2, -3].map((n) => addWeeks(cw, n));
  const [week, setWeek] = useState(cw);
  const [drafts, setDrafts] = useState<Set<string>>(new Set());
  useEffect(() => { void draftKeys().then((k) => setDrafts(new Set(k))); }, [week, outbox.length]);
  if (!data) return null;
  const deadline = data.settings.upload_deadline;
  const dl = deadlineOf(week, deadline);

  return (
    <>
      <PageHead title="حلقاتي" sub={<>{user.displayName} · موعد الرفع {WEEKDAYS[deadline.weekday]} <span className="num">{deadline.time}</span></>} />
      <WeekPicker value={week} onChange={setWeek} weeks={weeks} />
      {outbox.some((i) => i.failed) && <Notice tone="error">في الطابور أسبوع رفضه الخادم. افتح الحلقة المعلَّمة لتصحيحه.</Notice>}
      {data.branches.map((b) => {
        const circles = data.circles.filter((c) => c.branchId === b.id && c.status === "active");
        return (
          <section key={b.id} className="group" aria-labelledby={`b-${b.id}`}>
            <h2 id={`b-${b.id}`} className="group-title">فرع {b.name}</h2>
            {circles.length === 0 ? (
              <p className="sub">لا حلقات في هذا الفرع بعد. يضيفها مسؤول النظام من الإعداد.</p>
            ) : (
              <ul className="rows">
                {circles.map((c) => {
                  const sub = data.submissions.find((s) => s.circleId === c.id && s.weekStart === week);
                  const q = outbox.find((i) => i.cmd.circleId === c.id && i.cmd.weekStart === week);
                  const n = data.students.filter((s) => s.circleId === c.id && (s.status === "regular" || s.status === "dropout")).length;
                  const star: StarState = sub?.locked ? "approved" : sub ? "submitted" : "pending";
                  const state = q?.failed ? { t: "رُفض: يحتاج تصحيحاً", tone: "error" }
                    : q ? { t: "بانتظار الإرسال", tone: "warn" }
                      : sub ? { t: `رُفع · ${pct(sub.attendanceRate)}`, tone: "ok" }
                        : drafts.has(`draft:${c.id}:${week}`) ? { t: "مسودة محفوظة", tone: "warn" }
                          : { t: "لم ترفع", tone: "" };
                  return (
                    <li key={c.id} className="row row-link">
                      <Star state={star} />
                      <a className="row-main" href={href(`week/${c.id}/${week}`)}>
                        <span className="title">{c.name}</span>
                        <span className="sub">{data.teachers.find((t) => t.id === c.teacherId)?.fullName}، {studentsWord(n, c.gender)}</span>
                      </a>
                      <span className="state" data-tone={state.tone}>{state.t}</span>
                      <a className="row-aside" href={href(`circle/${c.id}`)} aria-label={`طلاب ${c.name}`}>الطلاب</a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      <p className="sub">موعد رفع {weekLabel(week)}: {WEEKDAYS[deadline.weekday]} <span className="num">{Number(dl.slice(8, 10))}/{Number(dl.slice(5, 7))}</span> الساعة <span className="num">{deadline.time}</span>.</p>
    </>
  );
}

function Dashboard({ user }: { user: User }) {
  const { data } = useSync();
  const cw = currentWeekStart();
  const weeks = [0, -1, -2, -3].map((n) => addWeeks(cw, n));
  const [week, setWeek] = useState<string | null>(null);
  const [d, setD] = useState<DashboardDTO | null>(null);
  const [stale, setStale] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const key = `dashboard:${week ?? "latest"}`;
    void (async () => {
      const cached = await loadCached<DashboardDTO>(key);
      if (cached && alive) setD(cached.value);
      try {
        const fresh = await api<DashboardDTO>(`/dashboard${week ? `?week=${week}` : ""}`);
        if (!alive) return;
        setD(fresh); setStale(null); setError(null);
        await saveCached(key, fresh);
        if (!week) setWeek(fresh.weekStart);
      } catch (e) {
        if (!alive) return;
        if (e instanceof Offline && cached) setStale(cached.at);
        else setError(errorText(e));
      }
    })();
    return () => { alive = false; };
  }, [week]);

  const total = d?.branches.reduce((a, b) => ({ students: a.students + b.students, flagged: a.flagged + b.flagged, missing: a.missing + b.notUploaded.length, circles: a.circles + b.circles }), { students: 0, flagged: 0, missing: 0, circles: 0 });

  return (
    <>
      <PageHead title="لوحة الفروع" sub={user.displayName} />
      <WeekPicker value={week ?? d?.weekStart ?? cw} onChange={setWeek} weeks={weeks} />
      {stale && <Notice>دون اتصال: تعرض اللوحة آخر بيانات محفوظة ({shortStamp(stale)}).</Notice>}
      {error && !d && <Notice tone="error">{error}</Notice>}
      {d && total && (
        <>
          <dl className="totals">
            <div><dt>الطلاب</dt><dd className="num">{total.students}</dd></div>
            <div><dt>الحلقات التي رفعت</dt><dd className="num">{total.circles - total.missing}<small>/{total.circles}</small></dd></div>
            <div><dt>المنبَّه عنهم</dt><dd className="num" data-tone={total.flagged ? "warn" : undefined}>{total.flagged}</dd></div>
          </dl>
          <div className="branches">
            {d.branches.map((b) => (
              <article key={b.id} className="branch" aria-label={`فرع ${b.name}`}>
                <header><h3>{b.name}</h3><span className="sub">{studentsWord(b.students)}</span></header>
                <div className="figure num" data-empty={b.attendanceRate === null}>{pct(b.attendanceRate)}</div>
                <div className="caption">{b.attendanceRate === null ? "لم ترفع أي حلقة هذا الأسبوع" : "نسبة الحضور"}</div>
                <ul className="facts">
                  <li data-tone={b.flagged ? "warn" : undefined}>منبَّه عنهم: <b className="num">{b.flagged}</b></li>
                  <li data-tone={b.notUploaded.length ? "warn" : "ok"}>
                    {b.notUploaded.length ? <>لم ترفع: {b.notUploaded.map((c) => c.name).join("، ")}</> : "كل الحلقات رفعت"}
                  </li>
                </ul>
              </article>
            ))}
          </div>
          {data && user.role !== "admin" && <p className="sub">التقارير الشهرية بانتظارك في <a href={href("monthly")}>التقارير الشهرية</a>.</p>}
        </>
      )}
    </>
  );
}
