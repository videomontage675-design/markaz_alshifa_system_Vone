// الشاشة الأولى بحسب الدور (docs/ux-research-and-ia.md §3):
// المشرف: «أي حلقة أُدخل الآن؟» — حلقاتي مرتبة بالحاجة، وحالة الأسبوع والموعد.
// الإدارة: «هل يحتاج شيء تدخلي؟» — ما يحتاج قرارك أولاً، ثم المؤشرات وتغيّرها، ثم الفروع مرتبة بالحاجة (ق-08).
import { useEffect, useState } from "react";
import {
  addWeeks, currentMonth, currentWeekStart, deadlineOf, latestDueWeek, monthLabel, previousMonth, weekLabel,
  type DashboardDTO, type MonthlyListItem,
} from "@alshifa/domain";
import type { User } from "../lib/api";
import { api, errorText, Offline } from "../lib/api";
import { useSync } from "../lib/sync";
import { useFetch } from "../lib/useFetch";
import { draftKeys, loadCached, saveCached } from "../lib/store";
import { Star, type StarState } from "../components/Star";
import { pct, shortStamp, studentsWord } from "../lib/format";
import { href } from "../lib/router";
import { arCount, byNeed, centerRate, delta, isPastDeadline, LOW_ATTENDANCE, managementAttention, type AttentionItem } from "../lib/insights";
import { AttentionList, Delta, Kpi, Meter, Notice, PageHead, SectionHead } from "../components/ui";

export const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function Home({ user }: { user: User }) {
  return user.role === "supervisor" ? <SupervisorHome /> : <Overview user={user} />;
}

export function WeekPicker({ value, onChange, weeks }: { value: string; onChange: (w: string) => void; weeks: string[] }) {
  return (
    <div className="week-picker" role="radiogroup" aria-label="الأسبوع">
      {weeks.map((w, i) => (
        <button key={w} type="button" role="radio" aria-checked={w === value} data-on={w === value} onClick={() => onChange(w)}>
          {i === 0 ? "هذا الأسبوع" : i === 1 ? "الأسبوع الماضي" : weekLabel(w).replace("أسبوع ", "")}
        </button>
      ))}
    </div>
  );
}

/** «الخميس 4/12 الساعة 20:00» */
export function deadlineText(week: string, d: { weekday: number; time: string }) {
  const dl = deadlineOf(week, d);
  return <>{WEEKDAYS[d.weekday]} <span className="num">{Number(dl.slice(8, 10))}/{Number(dl.slice(5, 7))}</span> الساعة <span className="num">{d.time}</span></>;
}

const recentWeeks = () => { const cw = currentWeekStart(); return [0, -1, -2, -3].map((n) => addWeeks(cw, n)); };

// ═══ المشرف ══════════════════════════════════════════════════════

type RowState = { label: string; tone: "action" | "ok" | "warn" | "error" | "done"; rank: number };

function SupervisorHome() {
  const { data, outbox } = useSync();
  const weeks = recentWeeks();
  const [week, setWeek] = useState(weeks[0]!);
  const [drafts, setDrafts] = useState<Set<string>>(new Set());
  useEffect(() => { void draftKeys().then((k) => setDrafts(new Set(k))); }, [week, outbox.length]);
  const lastMonth = previousMonth(currentMonth());
  const monthly = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${lastMonth}`);
  if (!data) return null;

  const deadline = data.settings.upload_deadline;
  const late = isPastDeadline(week, deadline);
  const active = data.circles.filter((c) => c.status === "active");

  const stateOf = (circleId: number): RowState => {
    const sub = data.submissions.find((s) => s.circleId === circleId && s.weekStart === week);
    const q = outbox.find((i) => i.cmd.circleId === circleId && i.cmd.weekStart === week);
    if (q?.failed) return { label: "يحتاج تصحيحاً", tone: "error", rank: 0 };
    if (q) return { label: "بانتظار الإرسال", tone: "warn", rank: 3 };
    if (sub?.locked) return { label: "معتمد", tone: "done", rank: 5 };
    if (sub) return { label: `رُفع · ${pct(sub.attendanceRate)}`, tone: "ok", rank: 4 };
    if (drafts.has(`draft:${circleId}:${week}`)) return { label: "أكمل", tone: "action", rank: 1 };
    return { label: "ابدأ", tone: "action", rank: 2 };
  };
  const done = active.filter((c) => stateOf(c.id).rank >= 3).length;
  const remaining = active.length - done;

  // ما يحتاج المشرف خارج الإدخال: تقرير الشهر، والمنقطعون في حلقاته
  const myCircleIds = new Set(active.map((c) => c.id));
  const dropouts = data.students.filter((s) => s.status === "dropout" && myCircleIds.has(s.circleId)).length;
  const toApprove = (monthly.data?.items ?? []).filter((i) => i.status === "draft" || i.status === "returned");
  const returned = toApprove.filter((i) => i.status === "returned").length;
  const attention: AttentionItem[] = [];
  if (returned) attention.push({ id: "returned", tone: "error", title: returned === 1 ? `أعادت المديرة تقرير ${monthLabel(lastMonth)} لحلقة بملاحظة` : `أعادت المديرة ${returned} تقارير لـ${monthLabel(lastMonth)} بملاحظات`, href: href(`monthly/${lastMonth}`), action: "افتح التقارير" });
  if (toApprove.length - returned > 0) attention.push({ id: "approve", tone: "warn", title: `تقرير ${monthLabel(lastMonth)} بانتظار اعتمادك (${toApprove.length - returned})`, href: href(`monthly/${lastMonth}`), action: "راجع واعتمد" });
  if (dropouts) attention.push({ id: "dropouts", tone: "info", title: `${arCount(dropouts, { one: "طالب واحد منقطع", two: "طالبان منقطعان", few: "طلاب منقطعون", many: "طالباً منقطعاً" })} في حلقاتك`, href: href("dropouts"), action: "عرض الأسماء" });

  const ordered = [...active].sort((a, b) => stateOf(a.id).rank - stateOf(b.id).rank);
  const many = data.branches.length > 1;
  const branchName = (id: number) => data.branches.find((b) => b.id === id)?.name;

  return (
    <>
      <PageHead title="حلقاتي" />
      <WeekPicker value={week} onChange={setWeek} weeks={weeks} />

      <section className="week-status" data-tone={remaining === 0 ? "ok" : late ? "error" : undefined} aria-label="حالة الأسبوع">
        <div className="week-status-main">
          <strong>{remaining === 0 ? "رُفعت كل حلقاتك" : <>بقي <span className="num">{remaining}</span> من <span className="num">{active.length}</span></>}</strong>
          <span className="sub">{late && remaining ? <>انتهى موعد الرفع: {deadlineText(week, deadline)}</> : <>آخر موعد: {deadlineText(week, deadline)}</>}</span>
        </div>
        <span className="bar" aria-hidden><span style={{ inlineSize: `${active.length ? (done / active.length) * 100 : 0}%` }} /></span>
      </section>

      {outbox.some((i) => i.failed) && <Notice tone="error">رفض الخادم أسبوعاً أرسلته. افتح الحلقة المعلَّمة «يحتاج تصحيحاً».</Notice>}

      <ul className="cards">
        {ordered.map((c) => {
          const st = stateOf(c.id);
          const n = data.students.filter((s) => s.circleId === c.id && (s.status === "regular" || s.status === "dropout")).length;
          const star: StarState = st.tone === "done" ? "approved" : st.tone === "ok" ? "submitted" : "pending";
          return (
            <li key={c.id}>
              <a className="circle-card" href={href(`week/${c.id}/${week}`)} data-tone={st.tone}>
                <Star state={star} />
                <span className="row-main">
                  <span className="title">{c.name}</span>
                  <span className="sub">{many && `${branchName(c.branchId)} · `}{data.teachers.find((t) => t.id === c.teacherId)?.fullName} · {studentsWord(n, c.gender)}</span>
                </span>
                <span className="pill" data-tone={st.tone}>{st.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {!active.length && <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>}

      {attention.length > 0 && (
        <section className="group">
          <SectionHead title="يحتاج انتباهك أيضاً" />
          <AttentionList items={attention} empty="" />
        </section>
      )}
    </>
  );
}

// ═══ الإدارة: المتابعة ══════════════════════════════════════════════

/** لوحة أسبوع، من الخادم مع نسخة محفوظة على الجهاز (ق-08: تعمل بآخر بيانات عند ضعف الاتصال). */
export function useDashboard(week: string | null | undefined) {
  const [d, setD] = useState<DashboardDTO | null>(null);
  const [stale, setStale] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (week === undefined) return;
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
      } catch (e) {
        if (!alive) return;
        if (e instanceof Offline && cached) setStale(cached.at);
        else setError(errorText(e));
      }
    })();
    return () => { alive = false; };
  }, [week]);
  return { d, stale, error };
}

function Overview({ user }: { user: User }) {
  const { data } = useSync();
  const weeks = recentWeeks();
  const deadline = data!.settings.upload_deadline;
  const [week, setWeek] = useState(() => latestDueWeek(deadline));
  const cur = useDashboard(week);
  const prev = useDashboard(addWeeks(week, -1));
  const lastMonth = previousMonth(currentMonth());
  const monthly = useFetch<{ items: MonthlyListItem[] }>(user.role === "manager" ? `/monthly?month=${lastMonth}` : null);

  const d = cur.d?.weekStart === week ? cur.d : null;
  const p = prev.d?.weekStart === addWeeks(week, -1) ? prev.d : null;
  const late = isPastDeadline(week, deadline);

  const attention = d ? managementAttention({
    role: user.role === "manager" ? "manager" : "admin",
    branches: d.branches, previous: p?.branches ?? null, pastDeadline: late,
    awaitingApproval: (monthly.data?.items ?? []).filter((i) => i.status === "supervisor_approved").length,
    approvalMonthHref: href(`monthly/${lastMonth}`), approvalMonthLabel: monthLabel(lastMonth),
  }) : [];

  const total = d?.branches.reduce((a, b) => ({ students: a.students + b.students, flagged: a.flagged + b.flagged, missing: a.missing + b.notUploaded.length, circles: a.circles + b.circles }), { students: 0, flagged: 0, missing: 0, circles: 0 });
  const rate = d ? centerRate(d.branches) : null;
  const prevRate = p ? centerRate(p.branches) : null;
  const prevFlagged = p?.branches.reduce((a, b) => a + b.flagged, 0);

  return (
    <>
      <PageHead title="المتابعة" sub={d && <>{weekLabel(week)} · {late ? "انتهى موعد الرفع" : <>آخر موعد للرفع {deadlineText(week, deadline)}</>}</>} />
      <WeekPicker value={week} onChange={setWeek} weeks={weeks} />
      {cur.stale && <Notice>دون اتصال: تعرض الصفحة آخر بيانات محفوظة ({shortStamp(cur.stale)}).</Notice>}
      {cur.error && !d && <Notice tone="error">{cur.error}</Notice>}
      {!d && !cur.error && <p className="sub">جارٍ التحميل…</p>}

      {d && total && (
        <>
          <section className="group" aria-labelledby="att">
            <SectionHead title="يحتاج قرارك" />
            <AttentionList items={attention} empty={late ? "لا شيء يحتاج تدخلك في هذا الأسبوع." : "لا شيء يحتاج تدخلك الآن. موعد الرفع لم يحِن بعد."} />
          </section>

          <dl className="kpis">
            <Kpi label="الحضور في المركز" value={pct(rate, "—")} tone={rate !== null && rate < LOW_ATTENDANCE ? "warn" : undefined}
              foot={<Delta value={delta(rate, prevRate)} />} />
            <Kpi label="الحلقات التي رفعت" value={total.circles - total.missing} of={total.circles}
              tone={late && total.missing ? "error" : undefined}
              foot={total.missing ? (late ? `${total.missing} متأخرة` : `${total.missing} لم ترفع بعد`) : "كل الحلقات رفعت"} />
            <Kpi label="المنقطعون" value={total.flagged} tone={total.flagged ? "warn" : undefined} href={total.flagged ? href("dropouts") : undefined}
              foot={prevFlagged !== undefined && prevFlagged !== total.flagged ? (total.flagged > prevFlagged ? `+${total.flagged - prevFlagged} عن الأسبوع السابق` : `${total.flagged - prevFlagged} عن الأسبوع السابق`) : "بلا تغيير"} />
            <Kpi label="الطلاب" value={total.students} foot={`في ${arCount(total.circles, { one: "حلقة واحدة", two: "حلقتين", few: "حلقات", many: "حلقة" })}`} />
          </dl>

          <section className="group">
            <SectionHead title="الفروع" link={{ href: href("dropouts"), label: "كل المنقطعين" }} />
            <p className="sub">مرتبة بحسب الحاجة: المتأخر أولاً، ثم الأدنى حضوراً.</p>
            <table className="report compare">
              <thead><tr><th>الفرع</th><th>الحضور</th><th>التغيّر</th><th>الرفع</th><th>المنقطعون</th><th>الطلاب</th></tr></thead>
              <tbody>
                {byNeed(d.branches, late).map((b) => {
                  const pb = p?.branches.find((x) => x.id === b.id);
                  const up = b.circles - b.notUploaded.length;
                  return (
                    <tr key={b.id} data-tone={late && b.notUploaded.length ? "error" : undefined}>
                      <th scope="row"><a href={href(`branch/${b.id}`)}>{b.name}</a></th>
                      <td data-label="الحضور" data-wide><Meter value={b.attendanceRate} low={LOW_ATTENDANCE} /></td>
                      <td data-label="التغيّر"><Delta value={delta(b.attendanceRate, pb?.attendanceRate)} />{!pb || pb.attendanceRate === null || b.attendanceRate === null ? <span className="sub">—</span> : null}</td>
                      <td data-label="الرفع" className="num" data-tone={late && b.notUploaded.length ? "error" : undefined}>
                        {up}/{b.circles}{b.notUploaded.length > 0 && <span className="sub"> · {late ? "متأخرة" : "لم ترفع"}: {b.notUploaded.map((c) => c.name).join("، ")}</span>}
                      </td>
                      <td data-label="المنقطعون" className="num" data-tone={b.flagged ? "warn" : undefined}>{b.flagged}</td>
                      <td data-label="الطلاب" className="num">{b.students}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}
