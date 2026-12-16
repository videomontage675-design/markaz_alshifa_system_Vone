// التقارير عند المديرة: متابعة ما رُفع وما اعتُمد، واعتماد الشهر دفعة واحدة، وتقارير جاهزة للطباعة.
import { liveCircles } from "../lib/live";
import { useState } from "react";
import {
  addWeeks, currentMonth, currentWeekStart, isCounted, isMonthOver, MONTHLY_STATUS_LABELS, monthlyConcerns, monthLabel, monthOfWeek, numbered, previousMonth, previousWeeks, rateOf, SIGN_ALL, SIGN_MANAGER, spanText, weekLabel, weeksOfMonth, type PeriodChoice,
  type BulkApproval, type MonthlyListItem, type RateKey, type SupportersReportDTO,
} from "@alshifa/domain";
import { api, errorText } from "../lib/api";
import { useSync } from "../lib/sync";
import { useFetch } from "../lib/useFetch";
import { href, replace } from "../lib/router";
import { pct, shortStamp } from "../lib/format";
import { arCount, dropOf, isPastDeadline } from "../lib/insights";
import { circlesPhrase, measures, show, studentsPhrase } from "../lib/stats-answer";
import { parseScope, periodTitle, scopeFacts, enrolled, type Model, type Period, type Scope } from "../lib/stats";
import { signals } from "../lib/signals";
import { studentLists } from "../lib/student-lists";
import { Bars } from "../components/Bars";
import { checkPeriod, MonthPicker, PeriodPicker, savedChoice } from "../components/PeriodPicker";
import { RangeGate } from "../components/ModelGate";
import { Ring } from "../components/Ring";
import { Share } from "../components/Share";
import { ScopePicker } from "../components/ScopePicker";
import { Notice, PageHead } from "../components/ui";
import { deadlineText, useDashboard, WeekPicker } from "./Home";

const sheetsLeft = (n: number) => arCount(n, { one: "كشف واحد", two: "كشفان", few: "كشوف", many: "كشفاً" });

export function ReportsHub() {
  const { data } = useSync();
  const month = previousMonth(currentMonth());
  const monthly = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  if (!data) return null;
  const deadline = data.settings.upload_deadline;
  const cw = currentWeekStart();
  const week = (w: string, label: string) => {
    const active = liveCircles(data, w);
    const n = active.filter((c) => data.submissions.some((s) => s.circleId === c.id && s.weekStart === w)).length;
    return { key: w, label, n, sub: isPastDeadline(w, deadline) ? "انتهى موعد الرفع" : undefined, value: n, of: active.length, text: `${n} من ${active.length}`, href: href(`uploads/${w}`) };
  };
  const last = week(addWeeks(cw, -1), "كشوف الأسبوع الماضي");
  const items = monthly.data?.items;
  const done = items?.filter((i) => i.status === "approved").length ?? 0;
  return (
    <>
      <PageHead title="التقارير" />
      <div className="halves">
        <section className="half group">
          <h2 className="group-title">متابعة التقارير</h2>
          <Bars max={liveCircles(data, cw).length} rows={[
            week(cw, "كشوف هذا الأسبوع"),
            ...(last.n < last.of ? [last] : []),
            ...(items ? [{ key: "m", label: `تقارير ${monthLabel(month)}`, sub: done === items.length ? "اعتُمدت كلها" : "ما اعتمدتِه منها", value: done, text: `${done} من ${items.length}`, href: href(`monthly/${month}`) }] : []),
          ]} />
          {monthly.error && !items && <Notice tone="error">{monthly.error}</Notice>}
          <p><a href={href(`monthly/${month}`)}>تقارير الأشهر السابقة</a></p>
        </section>
        <section className="half group">
          <h2 className="group-title">تقرير جديد</h2>
          <ul className="plain-list">
            {[["make/center", "للإدارة", "كل الفروع: ما تحسّن وما يحتاج متابعة"], ["make/branch", "لمشرف فرع", "أرقام فرعه مقارنة بالمركز، ومن يحتاج متابعة"], ["supporters", "للداعمين", "أرقام مجمّعة، دون أسماء ولا صور"]].map(([p, t, s]) => (
              <li key={p}><a href={href(p!)}><b>{t}<small>{s}</small></b><span>أنشئي ‹</span></a></li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

// ═══ كشوف الأسبوع: من لم يرفع؟ ═════════════════════════════════════

export function Uploads({ week: w }: { week?: string }) {
  const { data } = useSync();
  const cw = currentWeekStart();
  const week = w ?? cw;
  const { d: dash, error, stale } = useDashboard(week);
  const [busy, setBusy] = useState<number | null>(null);
  const [done, setDone] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<{ id: number; text: string } | null>(null);
  const deadline = data!.settings.upload_deadline;
  const d = dash?.weekStart === week ? dash : null;
  const left = (d?.branches ?? []).filter((b) => b.notUploaded.length).sort((a, b) => b.notUploaded.length - a.notUploaded.length);
  const n = left.reduce((a, b) => a + b.notUploaded.length, 0);
  const remind = async (branchId: number) => {
    setBusy(branchId); setFailed(null);
    try {
      const r = await api<{ remindedAt: string }>("/reminders", { body: { branchId, weekStart: week } });
      setDone((x) => ({ ...x, [branchId]: r.remindedAt }));
    } catch (e) { setFailed({ id: branchId, text: errorText(e) }); } finally { setBusy(null); }
  };
  return (
    <div className="narrow">
      <PageHead back={href("reports")} stepBack title="متابعة الرفع"
        sub={<>{weekLabel(week)}{d && <>، {n ? `بقي ${sheetsLeft(n)}` : "رُفعت كل الكشوف"}</>}. {isPastDeadline(week, deadline) ? "كان الموعد" : "الموعد"} {deadlineText(week, deadline)}.</>} />
      <WeekPicker value={week} onChange={(x) => replace(`uploads/${x}`)} />
      {stale && <Notice>دون اتصال: هذه آخر بيانات محفوظة ({shortStamp(stale)}).</Notice>}
      {!d && (error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ التحميل…</p>)}
      {d && (
        <ul className="branch-map" aria-label="ما رُفع في كل فرع">
          {d.branches.filter((b) => b.circles > 0).map((b) => (
            <li key={b.id}><a href={href(`branch/${b.id}`)}><Ring done={b.circles - b.notUploaded.length} of={b.circles} /><b>{b.name}</b></a></li>
          ))}
        </ul>
      )}
      {left.length > 0 && <h2 className="group-title">فروع بقي فيها كشوف</h2>}
      {left.length > 0 && (
        <ul className="remind-list">
          {left.map((b) => {
            const at = done[b.id] ?? b.remindedAt;
            const today = at && new Date(at).toDateString() === new Date().toDateString();
            return (
              <li key={b.id}>
                <div>
                  <a href={href(`branch/${b.id}`)}><b>فرع {b.name}</b></a>
                  <p className="sub">{b.notUploaded.length === b.circles ? `لم يُرفع شيء من ${b.circles}` : `رُفع ${b.circles - b.notUploaded.length} من ${b.circles}. بقي: ${b.notUploaded.map((c) => c.name).join("، ")}`}</p>
                  {at && !today && <p className="sub">آخر تذكير {shortStamp(at)}</p>}
                </div>
                {today ? <span className="reminded" role="status">✓ ذُكّر المشرف</span>
                  : <button className="btn btn-quiet" disabled={busy !== null} onClick={() => remind(b.id)}>{busy === b.id ? "جارٍ الإرسال…" : "ذكّري المشرف"}</button>}
                {failed?.id === b.id && <p className="field-error" role="alert">{failed.text}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {d && d.branches.length > 0 && (
        <Share doc={{
          title: "متابعة رفع الكشوف", sub: weekLabel(week),
          info: [["الحلقات", d.branches.reduce((a, b) => a + b.circles, 0)], ["رُفع", d.branches.reduce((a, b) => a + b.circles - b.notUploaded.length, 0)], ["بقي", n]],
          ...numbered({
            columns: ["الفرع", "الحلقات", "رُفع", "بقي", "الحلقات التي لم ترفع"],
            rows: d.branches.filter((b) => b.circles > 0).map((b) => [b.name, b.circles, b.circles - b.notUploaded.length, b.notUploaded.length, b.notUploaded.map((c) => c.name).join("، ") || "—"]),
          }),
          signatures: SIGN_MANAGER,
        }} />
      )}
    </div>
  );
}

// ═══ تقارير الشهر: السليم دفعة واحدة، وما يحتاج نظراً واحداً واحداً ═══

const CHUNK = 10;

const reasons = (i: MonthlyListItem, drop: number) => monthlyConcerns(i, drop).map((c) =>
  c === "missing" ? `لم يُرفع ${arCount(i.missingWeeks, { one: "أسبوع واحد", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً" })}`
    : c === "edit_open" ? "فيه كشف ينتظر التعديل" : `هبط الحضور من ${pct(i.previousRate)} إلى ${pct(i.attendanceRate)}`).join("، ");

export function ManagerMonthly({ month: m }: { month?: string }) {
  const last = previousMonth(currentMonth());
  const month = m ?? last;
  const { data, error, staleAt, reload } = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const items = data?.items ?? [];
  const over = isMonthOver(month);
  const turn = items.filter((i) => i.status === "draft" && over && i.missingWeeks < i.weeks);
  const drop = dropOf(useSync().data!.settings);
  const sound = turn.filter((i) => !monthlyConcerns(i, drop).length);
  const look = turn.filter((i) => monthlyConcerns(i, drop).length);
  const rest = items.filter((i) => !turn.includes(i));

  const approveAll = async () => {
    const ids = sound.map((i) => i.circleId);
    let done = 0, skipped = 0;
    setMsg(null); setProgress({ done, of: ids.length });
    try {
      for (let i = 0; i < ids.length; i += CHUNK) {
        const r = await api<BulkApproval>("/monthly/approve-sound", { body: { month, circleIds: ids.slice(i, i + CHUNK) } });
        done += r.approved.length; skipped += r.skipped.length;
        setProgress({ done, of: ids.length });
      }
      setMsg(skipped ? { tone: "warn", text: `اعتُمد ${done} من ${ids.length}. والباقي تغيّر منذ فتحتِ الصفحة، فراجعيه قبل اعتماده.` }
        : { tone: "ok", text: `اعتُمدت التقارير السليمة كلها (${done})، ووصل الخبر إلى المشرفين.` });
    } catch (e) {
      setMsg({ tone: "error", text: `${done ? `اعتُمد ${done} من ${ids.length} ثم توقف. ` : ""}${errorText(e)}` });
    } finally {
      setProgress(null);
      reload();
    }
  };
  const row = (i: MonthlyListItem, small: string, end: string, tone?: string) => (
    <li key={i.circleId}><a href={href(`month/${i.circleId}/${month}`)}><b>{i.circleName}، {i.branchName}<small>{small}</small></b><span data-tone={tone}>{end}</span></a></li>
  );
  return (
    <div className="narrow">
      <PageHead back={href("reports")} stepBack title={`تقارير ${monthLabel(month)}`} sub={over ? undefined : "لم ينتهِ الشهر بعد. تتغير التقارير مع كل كشف يُرفع."} />
      <MonthPicker value={month} disabled={!!progress} onChange={(x) => { setMsg(null); replace(`monthly/${x}`); }} />
      {staleAt && <Notice>دون اتصال: هذه آخر نسخة محفوظة ({shortStamp(staleAt)}).</Notice>}
      {!data && (error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ التحميل…</p>)}
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>
      {data && over && (
        <>
          {sound.length > 0 && (
            <section className="next-card">
              <div>
                <h2>{arCount(sound.length, { one: "تقرير واحد سليم", two: "تقريران سليمان", few: "تقارير سليمة", many: "تقريراً سليماً" })}</h2>
                <p className="sub">أسابيعها كاملة، ولا تعديل ينتظر، ولم يهبط حضورها 10 نقاط أو أكثر.</p>
              </div>
              <button className="btn btn-primary btn-big" disabled={!!progress || !!staleAt} onClick={approveAll}>
                {progress ? `جارٍ الاعتماد: ${progress.done} من ${progress.of}` : sound.length === 1 ? "اعتمديه" : sound.length === 2 ? "اعتمديهما معاً" : "اعتمديها كلها"}</button>
              <details className="more"><summary>اعرضي أسماءها</summary><ul className="plain-list">{sound.map((i) => row(i, `الحضور ${pct(i.attendanceRate)}`, "‹"))}</ul></details>
            </section>
          )}
          <section className="group">
            <h2 className="group-title">{look.length ? <>تحتاج نظرك <span className="num count-soft">({look.length})</span></> : sound.length ? "لا تقرير يحتاج نظراً خاصاً" : "لا شيء ينتظر اعتمادك في هذا الشهر"}</h2>
            <ul className="plain-list">{look.map((i) => row(i, reasons(i, drop), "راجعي ‹"))}</ul>
          </section>
        </>
      )}
      {rest.length > 0 && (
        <details className="more" open={!turn.length}>
          <summary>{turn.length ? "بقية الحلقات" : "كل الحلقات"} ({rest.length})</summary>
          <ul className="plain-list">{rest.map((i) => row(i, i.missingWeeks ? `لم يُرفع ${i.missingWeeks} من ${i.weeks}` : `الحضور ${pct(i.attendanceRate)}`,
            i.status === "draft" ? (over ? "لم ترفع شيئاً" : "لم ينتهِ الشهر") : MONTHLY_STATUS_LABELS[i.status], i.status === "approved" ? "ok" : i.status === "returned" ? "error" : undefined))}</ul>
        </details>
      )}
    </div>
  );
}

// ═══ تقرير جديد: للإدارة، أو لمشرف فرع ═════════════════════════════

const KEYS: RateKey[] = ["attendance", "hifz", "review", "grade"];
const juzPhrase = (n: number) => arCount(n, { one: "جزءاً واحداً", two: "جزأين", few: "أجزاء", many: "جزءاً" });

/** make/center، أو make/branch/<الفرع>. والفترة يختارها المستخدم (R25). */
/** عنوان التقرير بحسب نطاقه: «تقرير المركز» أو «تقرير فرع عناقب» أو «تقرير حلقة الهدى». */
export function scopeTitle(data: { branches: { id: number; name: string }[]; circles: { id: number; name: string }[] }, key: string) {
  const id = Number(key.slice(1));
  if (key[0] === "c") { const c = data.circles.find((x) => x.id === id); return c ? `تقرير ${c.name.startsWith("حلقة") ? c.name : `حلقة ${c.name}`}` : "تقرير حلقة"; }
  if (key[0] === "b") { const b = data.branches.find((x) => x.id === id); return b ? `تقرير فرع ${b.name}` : "تقرير فرع"; }
  return "تقرير المركز";
}

export function MakeReport({ route }: { route: string[] }) {
  const { data } = useSync();
  const [choice, setChoice] = useState<PeriodChoice>(() => savedChoice({ kind: "preset", preset: "last_month" }));
  if (!data) return null;
  const scope = route[1] === "branch" ? `b${route[2] ?? data.branches.find((b) => b.status === "active")?.id}` : route[1] === "circle" && route[2] ? `c${route[2]}` : "all";
  const period = checkPeriod(choice, "manager", data.settings);
  return (
    <div className="narrow wide-table">
      <PageHead back={href("reports")} title={scopeTitle(data, scope)} sub={period.weeks.length ? spanText(period.weeks[0]!, period.weeks.at(-1)!, data.settings.study_last_day) : undefined} />
      <ScopePicker role="manager" value={scope} onChange={(k) => replace(k === "all" ? "make/center" : `make/${k[0] === "b" ? "branch" : "circle"}/${k.slice(1)}`)} />
      <PeriodPicker role="manager" value={choice} onChange={setChoice} />
      {!period.error && <RangeReport key={`${scope}/${period.weeks[0]}/${period.weeks.at(-1)}`} weeks={period.weeks} name={period.name} scopeKey={scope} role="manager" />}
    </div>
  );
}

/** التقرير لفترة مختارة: تُحمَّل أسابيعها من الخادم، ثم يُبنى التقرير نفسه للمديرة والمشرف. */
export function RangeReport({ weeks, name, scopeKey, role }: { weeks: string[]; name: string; scopeKey: string; role: "manager" | "supervisor" }) {
  return (
    <RangeGate weeks={weeks} name={name}>{(m) => {
      const scope = parseScope(m, scopeKey);
      if (!scopeFacts(m, scope, weeks).length) return <Notice>لا كشوف مرفوعة في هذه الفترة.</Notice>;
      return <Report m={m} period={m.main!} scope={scope} role={role} />;
    }}</RangeGate>
  );
}

function Report({ m, period, scope, role }: { m: Model; period: Period; scope: Scope; role: "manager" | "supervisor" }) {
  const center = parseScope(m, "all");
  // isBranch: فرع أو حلقة (تقرير داخل فرع)؛ isCircle: حلقة واحدة، وصفوفها طلابها
  const isBranch = scope.branchId !== null;
  const isCircle = scope.circle !== null;
  const branchScope = isBranch ? parseScope(m, `b${scope.branchId}`) : center;
  const teacher = scope.circle ? m.boot.teachers.find((t) => t.id === scope.circle!.teacherId)?.fullName : undefined;
  // المشرف يرى فرعه وحده: لا مقارنة بالمركز، ولا أجزاء مكتملة (تُحسب في تقرير الداعمين للمديرة)
  const manager = role === "manager";
  const defs = measures(m);
  const title = (k: RateKey) => defs.find((d) => d.key === k)!.title;
  const rate = (k: RateKey, s: Scope, weeks = period.weeks) => rateOf(k, scopeFacts(m, s, weeks), m.good);
  const active = m.boot.branches.filter((b) => b.status === "active");
  const students = enrolled(m, scope);
  const fromM = monthOfWeek(period.weeks[0]!), toM = monthOfWeek(period.weeks.at(-1)!);
  // الأجزاء تُحسب بالأشهر الكاملة: إن لم تطابقها الفترة لا نعرض رقماً قد يضلّل
  const wholeMonths = period.weeks.join() === months(fromM, toM).flatMap(weeksOfMonth).join();
  const juz = useJuz(manager && wholeMonths ? fromM : null, toM, active.map((b) => b.id));
  const mine = isCircle ? undefined : isBranch ? juz?.perBranch.find((b) => b.branch === m.boot.branches.find((x) => x.id === scope.branchId)!.name) : juz?.totals;
  const now = rate("hifz", scope), old = period.previous ? rate("hifz", scope, period.previous.weeks) : null, all = rate("hifz", center);

  const change = active.flatMap((b) => {
    const s = parseScope(m, `b${b.id}`);
    const a = rate("hifz", s), p = period.previous ? rate("hifz", s, period.previous.weeks) : null;
    return a === null || p === null ? [] : [{ name: b.name, from: show("hifz", p), to: show("hifz", a), d: Math.round(a * 100) - Math.round(p * 100) }];
  }).sort((a, b) => b.d - a.d);
  const best = change[0], worst = change.at(-1);
  const text = [
    isCircle ? `في ${scope.name} ${studentsPhrase(students.length)}${teacher ? `، ومعلمها ${teacher}` : ""}.` : `في ${scope.name} ${studentsPhrase(students.length)} في ${circlesPhrase(new Set(students.map((s) => s.circleId)).size)}.`,
    mine ? (mine.juzGained ? `أكملوا ${juzPhrase(mine.juzGained)} ${period.phrase}.` : `لم يُكمل أحد جزءاً جديداً ${period.phrase}.`) : "",
    now === null ? "" : `تقدّم كل أسبوع حفظ ${show("hifz", now)} منهم في المتوسط${manager && isBranch && all !== null ? `، ومتوسط المركز ${show("hifz", all)}` : ""}${old !== null ? `${isBranch ? ". و" : "، و"}${show("hifz", old) === show("hifz", now) ? `هي نسبة ${period.previous!.label} نفسها` : `كانت النسبة ${show("hifz", old)} في ${period.previous!.label}`}` : ""}.`,
    !isBranch && best && best.d > 0 ? `أكثر الفروع تحسناً في الحفظ ${best.name} (من ${best.from} إلى ${best.to}).` : "",
    !isBranch && worst && worst.d < 0 ? `وأكثرها انخفاضاً ${worst.name} (من ${worst.from} إلى ${worst.to}).` : "",
  ].filter(Boolean).join(" ");

  const inPeriod = new Set(period.weeks);
  const studentRate = (k: RateKey, id: number) => rateOf(k, (m.byStudent.get(id) ?? []).filter((f) => inPeriod.has(f.week)), m.good);
  const rows = isCircle ? [] : isBranch
    ? m.boot.circles.filter((c) => c.branchId === scope.branchId && c.status === "active").map((c) => ({ key: `c${c.id}`, name: c.name, sub: m.boot.teachers.find((t) => t.id === c.teacherId)?.fullName }))
    : active.map((b) => ({ key: `b${b.id}`, name: b.name, sub: undefined }));
  const lists = studentLists(m).filter((l) => l.key === "dropout" || l.key === "risk").map((l) => ({ ...l, who: students.filter((s) => isCounted(s.status) && l.test(s)) })).filter((l) => l.who.length);
  const follow = signals(m);
  const columns = isCircle ? ["الطالب", ...KEYS.map((k) => defs.find((d) => d.key === k)!.label)] : [isBranch ? "الحلقة" : "الفرع", "الطلاب", ...KEYS.map((k) => defs.find((d) => d.key === k)!.label)];
  const data = isCircle
    ? students.map((x) => ({ key: `s${x.id}`, name: x.fullName, sub: undefined as string | undefined, n: null as number | null, v: KEYS.map((k) => studentRate(k, x.id)) }))
    : rows.map((r) => { const s = parseScope(m, r.key); return { ...r, n: enrolled(m, s).length as number | null, v: KEYS.map((k) => rate(k, s)) }; });
  const unit = isCircle ? "الحلقة" : "الفرع";
  const groupTitle = isCircle ? "طلاب الحلقة" : isBranch ? "حلقات الفرع" : "الفروع";

  return (
    <article className="supporters">
      <p className="lead">{text}</p>
      <dl className="three-figures framed">
        <div><dt>الطلاب</dt><dd className="num">{students.length}</dd></div>
        {manager && !isCircle && <div><dt>أجزاء أُكملت</dt><dd className="num">{mine ? mine.juzGained : "—"}</dd></div>}
        <div><dt>الحضور</dt><dd className="num">{show("attendance", rate("attendance", scope))}</dd></div>
      </dl>
      {isBranch && (
        <div className="table-wrap"><table className="report">
          <thead><tr><th></th><th>{unit}</th>{period.previous && <th>{unit} في {period.previous.label}</th>}{isCircle && <th>الفرع</th>}{manager && <th>المركز</th>}</tr></thead>
          <tbody>{KEYS.map((k) => <tr key={k}><td>{title(k)}</td><td className="num"><b>{show(k, rate(k, scope))}</b></td>{period.previous && <td className="num">{show(k, rate(k, scope, period.previous.weeks))}</td>}{isCircle && <td className="num">{show(k, rate(k, branchScope))}</td>}{manager && <td className="num">{show(k, rate(k, center))}</td>}</tr>)}</tbody>
        </table></div>
      )}
      <section className="group">
        <h2 className="group-title">{groupTitle} {period.phrase}</h2>
        <div className="table-wrap"><table className="report">
          <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{data.map((r) => <tr key={r.key}><td>{r.name}{r.sub && <small className="cell-sub sub">{r.sub}</small>}</td>{r.n !== null && <td className="num">{r.n}</td>}{r.v.map((v, i) => <td key={i} className="num">{show(KEYS[i]!, v)}</td>)}</tr>)}</tbody>
        </table></div>
        <p className="sub">عدد الطلاب كما هو الآن. و«الحفظ» نسبة من وصلوا كل أسبوع إلى سورة أو جزء أبعد، و«التقدير» نسبة {title("grade")}.</p>
      </section>
      {!isBranch && follow.length > 0 && (
        <section className="group"><h2 className="group-title">يحتاج متابعة الآن</h2>
          <ul className="pairs">{follow.map((s) => <li key={s.id}><span><b>{s.title}.</b> {s.detail}</span></li>)}</ul></section>
      )}
      {isBranch && lists.map((l) => (
        <section key={l.key} className="group"><h2 className="group-title">{l.title} <span className="num count-soft">({l.who.length})</span></h2>
          <p className="sub">{l.about}.</p>
          <ul className="pairs">{l.who.map((s) => <li key={s.id}><span>{s.fullName}</span><span className="sub">{m.circles.get(s.circleId)?.name}</span></li>)}</ul></section>
      ))}
      <Share doc={{
        title: isBranch ? `تقرير ${scope.name}` : "تقرير المركز", sub: periodTitle(period), note: text,
        info: [...(isCircle ? [["الفرع", m.boot.branches.find((b) => b.id === scope.branchId)?.name ?? "—"], ["المعلم", teacher ?? "—"]] as [string, string][] : []), ["الطلاب", students.length], ...(manager && !isCircle ? [["أجزاء أُكملت", mine ? mine.juzGained : "—"] as [string, string | number]] : []), ["الحضور", show("attendance", rate("attendance", scope))]],
        ...numbered({
          heading: groupTitle, columns: [columns[0]!, ...(isBranch && !isCircle ? ["المعلم"] : []), ...columns.slice(1)],
          rows: data.map((r) => [r.name, ...(isBranch && !isCircle ? [r.sub ?? "—"] : []), ...(r.n !== null ? [r.n] : []), ...r.v.map((v, i) => show(KEYS[i]!, v))]),
        }),
        more: [
          ...(isBranch ? [{
            heading: isCircle ? "الحلقة والفرع" : manager ? "الفرع والمركز" : "الفرع", columns: ["المؤشر", unit, ...(period.previous ? [`${unit} في ${period.previous.label}`] : []), ...(isCircle ? ["الفرع"] : []), ...(manager ? ["المركز"] : [])],
            rows: KEYS.map((k) => [title(k), show(k, rate(k, scope)), ...(period.previous ? [show(k, rate(k, scope, period.previous.weeks))] : []), ...(isCircle ? [show(k, rate(k, branchScope))] : []), ...(manager ? [show(k, rate(k, center))] : [])]),
          }] : []),
          ...(!isBranch && follow.length ? [{ heading: "يحتاج متابعة الآن", columns: ["الأمر", "التفاصيل"], rows: follow.map((s) => [s.title, s.detail]) }] : []),
          ...(isBranch ? lists.map((l) => numbered({ heading: l.title, columns: ["اسم الطالب", "الحلقة"], rows: l.who.map((s) => [s.fullName, m.circles.get(s.circleId)?.name ?? "—"]) })) : []),
        ],
        signatures: manager ? SIGN_MANAGER : SIGN_ALL.slice(1),
      }} />
    </article>
  );
}

const months = (from: string, to: string) => { const out = [to]; while (out[0]! > from) out.unshift(previousMonth(out[0]!)); return out; };

/** الأجزاء المكتملة تُحسب في الخادم (تحتاج مواضع الحفظ). ودون اتصال يبقى مكانها فارغاً. */
function useJuz(from: string | null, to: string, branchIds: number[]) {
  const { data } = useFetch<SupportersReportDTO>(from ? `/reports/supporters?from=${from}&to=${to}&branches=${branchIds.join(",")}` : null);
  return data;
}
