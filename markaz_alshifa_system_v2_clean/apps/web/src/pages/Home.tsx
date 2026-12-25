// الشاشة الأولى بحسب الدور (docs/03-design/ux/ux-research-and-ia.md §3):
// المشرف: ترحيب، ثم حال أسبوعه، ثم أقسامه (Supervisor.tsx).
// المديرة: ترحيب، ثم ما ينتظر قرارها، ثم أقسامها (ManagerHome.tsx).
// مسؤول النظام: ترحيب، ثم ما ينقص النظام، ثم أقسام الإعداد (AdminHome.tsx). و«المتابعة» (Overview): المؤشرات والفروع مرتبة بالحاجة (ق-08).
import { useEffect, useState } from "react";
import { addWeeks, currentWeekStart, deadlineOf, latestDueWeek, spanText, todayAtCenter, weekLabel, weekStartOf, weekTitle, type DashboardDTO } from "@alshifa/domain";
import type { User } from "../lib/api";
import { api, errorText, Offline } from "../lib/api";
import { NavIcon } from "../components/Icon";
import { useSync } from "../lib/sync";
import { loadCached, saveCached } from "../lib/store";
import { pct, shortStamp } from "../lib/format";
import { href } from "../lib/router";
import { arCount, byNeed, centerRate, delta, isPastDeadline, lowOf, dropOf, managementAttention } from "../lib/insights";
import { AttentionList, Delta, Kpi, Meter, Notice, PageHead, SectionHead } from "../components/ui";
import { AdminHome } from "./AdminHome";
import { ManagerHome } from "./ManagerHome";
import { SupervisorHome } from "./Supervisor";
import { TeacherHome } from "./Teacher";

export const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function Home({ user }: { user: User }) {
  // الرئيسية بمساحة العمل: الدور الجديد يرث رئيسية مساحته
  return user.workspace === "supervisor"
    ? (user.role === "teacher" ? <TeacherHome /> : <SupervisorHome user={user} />)
    : user.workspace === "manager" ? <ManagerHome user={user} /> : <AdminHome user={user} />;
}

/**
 * اختيار الأسبوع (R26): «هذا الأسبوع» بلمسة، وأي أسبوع آخر بحقل التاريخ. أي يوم يُختار يُعرض أسبوعه كاملاً.
 * oldest: أقدم أسبوع يُختار، إن كانت البيانات في الجهاز وحده. ودونه يُختار أي أسبوع مضى.
 */
/** هذا الأسبوع، والماضي، وأي أسبوع آخر من التقويم. وتحتها أيام الأسبوع المختار. */
export function WeekPicker({ value, onChange, oldest }: { value: string; onChange: (w: string) => void; oldest?: string }) {
  const { data } = useSync();
  const last = data?.settings.study_last_day ?? 3;
  const cw = currentWeekStart();
  const prev = addWeeks(cw, -1);
  const other = value !== cw && value !== prev;
  return (
    <div className="week-choose">
      <div className="period-chips" role="group" aria-label="الأسبوع">
        <button type="button" className="pill" data-on={value === cw} aria-pressed={value === cw} onClick={() => onChange(cw)}>هذا الأسبوع</button>
        <button type="button" className="pill" data-on={value === prev} aria-pressed={value === prev} disabled={Boolean(oldest && prev < oldest)} onClick={() => onChange(prev)}>الماضي</button>
        <label className="pill date-pill" data-on={other}>
          <NavIcon name="calendar" />
          <span className={other ? "num" : undefined}>{other ? `${Number(value.slice(8, 10))}/${Number(value.slice(5, 7))}` : "أسبوع آخر"}</span>
          <input type="date" lang="en-GB" min={oldest} max={todayAtCenter()} value={other ? value : ""} aria-label="أسبوع آخر: اختاري يوماً منه"
            onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* المتصفح يفتحه وحده */ } }}
            onChange={(e) => { if (e.target.value) onChange(weekStartOf(e.target.value)); }} />
        </label>
      </div>
      <p className="period-line" role="status">{spanText(value, value, last)}</p>
    </div>
  );
}

/** «الخميس 10/12، الساعة 8 مساءً» */
export function deadlineText(week: string, d: { weekday: number; time: string }) {
  const dl = deadlineOf(week, d);
  const [h, m] = d.time.split(":").map(Number) as [number, number];
  return <>{WEEKDAYS[d.weekday]} <span className="num">{Number(dl.slice(8, 10))}/{Number(dl.slice(5, 7))}</span>، الساعة <span className="num">{h % 12 || 12}{m > 0 && `:${String(m).padStart(2, "0")}`}</span> {h < 12 ? "صباحاً" : "مساءً"}</>;
}


// ═══ مسؤول النظام: المتابعة ══════════════════════════════════════════════

/** لوحة أسبوع، من الخادم مع نسخة محفوظة على الجهاز (ق-08: تعمل بآخر بيانات عند ضعف الاتصال). */
export function useDashboard(week: string | null | undefined) {
  const { pulse } = useSync();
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
  }, [week, pulse]);
  return { d, stale, error };
}

export function Overview() {
  const { data } = useSync();
  const deadline = data!.settings.upload_deadline;
  const [week, setWeek] = useState(() => latestDueWeek(deadline));
  const cur = useDashboard(week);
  const prev = useDashboard(addWeeks(week, -1));

  const d = cur.d?.weekStart === week ? cur.d : null;
  const p = prev.d?.weekStart === addWeeks(week, -1) ? prev.d : null;
  const late = isPastDeadline(week, deadline);

  const attention = d ? managementAttention({
    branches: d.branches, previous: p?.branches ?? null, pastDeadline: late, drop: dropOf(data!.settings),
  }) : [];

  const total = d?.branches.reduce((a, b) => ({ students: a.students + b.students, flagged: a.flagged + b.flagged, missing: a.missing + b.notUploaded.length, circles: a.circles + b.circles }), { students: 0, flagged: 0, missing: 0, circles: 0 });
  const rate = d ? centerRate(d.branches) : null;
  const prevRate = p ? centerRate(p.branches) : null;
  const prevFlagged = p?.branches.reduce((a, b) => a + b.flagged, 0);

  return (
    <>
      <PageHead title="المتابعة" sub={d && <>{weekLabel(week)} · {late ? "انتهى موعد الرفع" : <>آخر موعد للرفع {deadlineText(week, deadline)}</>}</>} />
      <WeekPicker value={week} onChange={setWeek} />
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
            <Kpi label="الحضور في المركز" value={pct(rate, "—")} tone={rate !== null && rate < lowOf(data!.settings) ? "warn" : undefined}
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
            <table className="report compare">
              <thead><tr><th>الفرع</th><th>الحضور</th><th>التغيّر</th><th>الرفع</th><th>المنقطعون</th><th>الطلاب</th></tr></thead>
              <tbody>
                {byNeed(d.branches, late).map((b) => {
                  const pb = p?.branches.find((x) => x.id === b.id);
                  const up = b.circles - b.notUploaded.length;
                  return (
                    <tr key={b.id} data-tone={late && b.notUploaded.length ? "error" : undefined}>
                      <th scope="row"><a href={href(`branch/${b.id}`)}>{b.name}</a></th>
                      <td data-label="الحضور" data-wide><Meter value={b.attendanceRate} low={lowOf(data!.settings)} /></td>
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
