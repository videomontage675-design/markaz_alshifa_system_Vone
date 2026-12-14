// شاشات المشرف: الرئيسية، و«حلقاتي» (كشوف الأسبوع)، وكشوف الأسابيع المرفوعة، واختيار حلقة لملف Excel.
import { useEffect, useState } from "react";
import { addWeeks, saturdayLabel, currentMonth, currentWeekStart, monthLabel, monthOfWeek, previousMonth, spanText, weekLabel, weekTitle, type CircleDTO, type MonthlyListItem, type PeriodChoice } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { liveCircles } from "../lib/live";
import { useFetch } from "../lib/useFetch";
import { draftKeys, loadDraft } from "../lib/store";
import { matchesCircle, openingBranch, SEARCH_FROM, sortSheets, type BranchChoice } from "../lib/circles";
import { branchOf, sheetState, tasksOf, type SheetState, type Task } from "../lib/tasks";
import { branchesText, sectionCounts, SUPERVISOR_SECTIONS } from "../lib/sections";
import type { User } from "../lib/api";
import { pct, studentsWord } from "../lib/format";
import { arCount, isPastDeadline } from "../lib/insights";
import { go, href, replace } from "../lib/router";
import { ScopePicker } from "../components/ScopePicker";
import { Empty, Notice, PageHead, SubTabs } from "../components/ui";
import { Tiles } from "../components/Tiles";
import { ExcelPanel } from "./ExcelPanel";
import { deadlineText, WeekPicker } from "./Home";
import { RangeReport } from "./ManagerReports";
import { checkPeriod, PeriodPicker, savedChoice } from "../components/PeriodPicker";

/** بيانات الجهاز تحمل ما رُفع في آخر 12 أسبوعاً. */
const WEEKS_KNOWN = 12;

const STATE: Record<SheetState, { text: string; tone?: string }> = {
  fix: { text: "تحتاج تصحيحاً", tone: "error" },
  reopened: { text: "مفتوحة للتعديل", tone: "warn" },
  todo: { text: "لم تُرفع" },
  queued: { text: "بانتظار الإرسال", tone: "warn" },
  asked: { text: "طُلب تعديلها", tone: "warn" },
  done: { text: "✓ رُفعت", tone: "ok" },
};
const isOpen = (s: SheetState) => s === "fix" || s === "reopened" || s === "todo";
const sheetHref = (circleId: number, week: string, s: SheetState) => href(isOpen(s) ? `week/${circleId}/${week}` : `report/week/${circleId}/${week}`);

const CIRCLES = { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" };

function Name({ c, extra }: { c: CircleDTO; extra?: string }) {
  const { data } = useSync();
  const small = [branchOf(data!, c), extra].filter(Boolean).join("، ");
  return <b>{c.name}{small && <small>{small}</small>}</b>;
}

/** كشوف أسبوع: ما بقي، وما يُعمل الآن، وما أعادته المديرة. تشترك فيها الرئيسية و«حلقاتي». */
function useWeekWork(past?: string) {
  const { data, outbox } = useSync();
  const week = past ?? currentWeekStart();
  const [drafts, setDrafts] = useState<Map<string, number[]>>(new Map());
  // مسودات هذا الأسبوع، ومن أُكّد فيها من الطلاب
  useEffect(() => {
    let alive = true;
    void draftKeys()
      .then((keys) => Promise.all(keys.filter((k) => k.endsWith(`:${week}`)).map(async (k): Promise<[string, number[]]> => {
        const d = await loadDraft(Number(k.split(":")[1]), week);
        return [k, Object.entries(d?.done ?? {}).filter(([, ok]) => ok).map(([id]) => Number(id))];
      })))
      .then((all) => { if (alive) setDrafts(new Map(all)); }, () => undefined);
    return () => { alive = false; };
  }, [outbox, week]);
  const lastMonth = past ? monthOfWeek(past) : previousMonth(currentMonth());
  const monthly = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${lastMonth}`);
  if (!data) return null;

  // شهر معتمد لا يقبل أسبوعاً جديداً: نقولها قبل الإدخال لا بعده
  const monthStatus = (c: CircleDTO) => monthly.data?.items.find((i) => i.circleId === c.id && i.month === lastMonth)?.status;
  const closed = (c: CircleDTO) => Boolean(past) && monthStatus(c) === "approved";
  const hasDraft = (id: number) => drafts.has(`draft:${id}:${week}`);
  const roster = (c: CircleDTO) => data.students.filter((s) => s.circleId === c.id && (s.status === "regular" || s.status === "dropout"));
  const entered = (c: CircleDTO) => { const ok = drafts.get(`draft:${c.id}:${week}`) ?? []; return roster(c).filter((s) => ok.includes(s.id)).length; };
  const tasks = tasksOf(data, outbox, week, hasDraft).filter((t) => !(t.state === "todo" && closed(t.circle)));
  const active = liveCircles(data, week);
  const left = active.filter((c) => !closed(c) && isOpen(sheetState(data, outbox, c.id, week))).length;
  const returned = past ? [] : (monthly.data?.items ?? []).filter((i) => i.status === "returned");
  return { data, outbox, week, tasks, active, left, returned, closed, hasDraft, roster, entered };
}

const actionText = (t: Task, draft: boolean) =>
  t.state === "reopened" ? "عدّل الكشف" : t.state === "fix" ? "افتح الكشف" : draft ? "أكمل الإدخال" : "ابدأ الإدخال";

// ═══ الرئيسية: ترحيب، ثم حال الأسبوع، ثم الأقسام ═════════════════
// المستخدم يعرف أين هو وماذا يستطيع، ثم يختار. الموعد معلومة لا إنذار.

export function SupervisorHome({ user }: { user: User }) {
  const work = useWeekWork();
  if (!work) return null;
  const { data, week, tasks, active, left, returned, hasDraft } = work;
  const next = tasks[0];
  const done = active.length - left;
  const deadline = data.settings.upload_deadline;
  const counts = sectionCounts(data, tasks, returned.length);
  // حساب اسمه «مشرف عناقب»: لا نكرر الفرع تحته
  const named = data.branches.every((b) => user.displayName.includes(b.name));
  return (
    <div className="narrow home">
      <header className="greet">
        <p>السلام عليكم</p>
        <h1>{user.displayName}</h1>
        {!named && <p>{branchesText(data.branches.map((b) => b.name))}</p>}
      </header>

      {active.length > 0 ? (
        <section className="week-card" aria-label="هذا الأسبوع">
          <p className="week-name">{weekTitle(week)}</p>
          <p className="week-dates">{spanText(week, week, data.settings.study_last_day)}</p>
          <h2>{!left ? "اكتمل هذا الأسبوع، شكراً لك" : done ? `أنجزت ${done} من ${arCount(active.length, { ...CIRCLES, two: "حلقتين" })}` : `لديك ${arCount(active.length, CIRCLES)} هذا الأسبوع`}</h2>
          {done > 0 && <div className="week-bar" aria-hidden><span style={{ inlineSize: `${(done / active.length) * 100}%` }} /></div>}
          {left > 0 && <p className="week-due">{isPastDeadline(week, deadline) ? "كان موعد الرفع" : "موعد الرفع"}: {deadlineText(week, deadline)}</p>}
          {next ? (
            <>
              <p className="week-next">
                {next.state === "reopened" ? "سمحت المديرة بتعديل" : next.state === "fix" ? "يحتاج تصحيحاً:" : "التالية:"}{" "}
                <b>{[next.circle.name, branchOf(data, next.circle), next.week !== week && weekLabel(next.week)].filter(Boolean).join("، ")}</b>
              </p>
              <a className="btn btn-big" href={href(`week/${next.circle.id}/${next.week}`)}>{actionText(next, hasDraft(next.circle.id))}</a>
            </>
          ) : <a className="btn btn-big" href={href("sheets")}>عرض الكشوف</a>}
        </section>
      ) : <NotStarted data={data} week={week} />}

      {returned[0] && (
        <a className="home-note" href={href(returned.length === 1 ? `month/${returned[0].circleId}/${returned[0].month}` : `monthly/${returned[0].month}`)}>
          <span>{returned.length === 1 ? `أعادت المديرة تقرير ${returned[0].circleName}` : `أعادت المديرة ${arCount(returned.length, { one: "تقريراً", two: "تقريرين", few: "تقارير", many: "تقريراً" })}`}</span>
          <b>اقرأ ‹</b>
        </a>
      )}

      <Tiles sections={SUPERVISOR_SECTIONS} counts={counts} userId={user.id} />
    </div>
  );
}

/** لا كشف مطلوب هذا الأسبوع: إما لم يبدأ الفرع في النظام بعد (R27)، وإما لا حلقات فيه. */
function NotStarted({ data, week }: { data: NonNullable<ReturnType<typeof useSync>["data"]>; week: string }) {
  if (!data.circles.some((c) => c.status === "active")) return <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>;
  const next = data.branches.map((b) => b.liveFrom).filter((d): d is string => !!d && d > week).sort()[0];
  return (
    <section className="week-card" aria-label="بداية الفرع">
      <h2>{next ? `يبدأ فرعك في النظام ${saturdayLabel(next)}` : "لم يُحدَّد بعد يوم بداية فرعك في النظام"}</h2>
      <p className="week-dates">{next ? "لا يُرفع كشف قبله. حتى ذلك اليوم يبقى تقرير واتساب كما هو." : "تحدده المديرة، ويصلك تنبيه حين تحدده."}</p>
    </section>
  );
}

// ═══ حلقاتي: كشوف هذا الأسبوع، أو أسبوع سابق ═════════════════════
// شريط الفروع، ثم بطاقة لكل حلقة: حالها، وما أُدخل منها، وما يُعمل فيها.

/** يبقى الفرع المختار حين يعود المشرف من الإدخال. */
let lastBranch: BranchChoice | undefined;

export function Circles({ week: past }: { week?: string }) {
  const work = useWeekWork(past);
  const [chosen, setChosen] = useState(lastBranch);
  const [text, setText] = useState("");
  if (!work) return null;
  const { data, outbox, week, tasks, active, left, closed, roster, entered } = work;
  const inWeek = (t: Task) => (t.week === week && t.state === "todo" ? entered(t.circle) : 0);
  const all = sortSheets([
    ...tasks.filter((t) => t.week !== week), // كشف قديم رُفض أو فُتح للتعديل
    ...active.map((circle) => ({ circle, week, state: sheetState(data, outbox, circle.id, week) })),
  ], inWeek);
  const branches = data.branches.filter((b) => all.some((t) => t.circle.branchId === b.id));
  const branch = branches.length > 1 ? openingBranch(branches.map((b) => b.id), chosen, tasks[0]) : null;
  const inBranch = all.filter((t) => branch === null || t.circle.branchId === branch);
  const teacher = (c: CircleDTO) => data.teachers.find((t) => t.id === c.teacherId)?.fullName ?? "";
  const searching = inBranch.length > SEARCH_FROM;
  const shown = searching ? inBranch.filter((t) => matchesCircle(t.circle, teacher(t.circle), text)) : inBranch;
  const choose = (b: BranchChoice) => { lastBranch = b; setChosen(b); setText(""); };
  const chip = (id: BranchChoice, name: string) => {
    const mine = active.filter((c) => id === null || c.branchId === id);
    const complete = mine.every((c) => !isOpen(sheetState(data, outbox, c.id, week)));
    return (
      <button key={id ?? "all"} type="button" aria-pressed={branch === id} onClick={() => choose(id)}>
        {name}<small>{complete && <span aria-label="مكتمل">✓ </span>}<span className="num">{mine.length}</span></small>
      </button>
    );
  };

  return (
    <div className="narrow circles">
      <PageHead back={past ? href("weeks") : undefined} title={past ? weekLabel(week) : "حلقاتي"}
        sub={!active.length ? undefined : <>{!past && `${weekLabel(week)}، `}{!left ? "اكتملت الكشوف" : left === active.length ? arCount(left, CIRCLES) : `بقي ${arCount(left, CIRCLES)} من ${active.length}`}</>} />

      {branches.length > 1 && <div className="branch-bar" role="group" aria-label="الفروع">{chip(null, "الكل")}{branches.map((b) => chip(b.id, b.name))}</div>}
      {searching && <input className="input" type="search" autoComplete="off" aria-label="ابحث عن حلقة" placeholder="ابحث باسم الحلقة أو المعلم" value={text} onChange={(e) => setText(e.target.value)} />}

      <ul className="circle-cards">
        {shown.map((t) => {
          const c = t.circle, total = roster(c).length, n = inWeek(t);
          const shut = t.state === "todo" && closed(c);
          const rate = isOpen(t.state) ? null : data.submissions.find((s) => s.circleId === c.id && s.weekStart === t.week)?.attendanceRate;
          const state = n ? { text: "قيد الإدخال", tone: "warn" } : t.state === "todo" ? { text: "لم تبدأ", tone: undefined } : STATE[t.state];
          const body = (
            <>
              <span className="cc-top"><b>{c.name}</b><span className="badge" data-tone={shut ? undefined : state.tone}>{shut ? "لم تُرفع" : state.text}</span></span>
              <span className="cc-sub">{[branch === null && branchOf(data, c), t.week !== week && weekLabel(t.week), studentsWord(total, c.gender), teacher(c)].filter(Boolean).join("، ")}</span>
              {n > 0 && <span className="cc-bar" aria-hidden><span style={{ inlineSize: `${(n / total) * 100}%` }} /></span>}
              <span className="cc-end">
                <span>{shut ? "اعتُمد تقرير الشهر" : n > 0 ? `أدخلت ${n} من ${total}` : t.state === "fix" ? "لم يُقبل، افتحه لتعرف السبب" : t.state === "reopened" ? "سمحت المديرة بتعديله" : rate != null ? `الحضور ${pct(rate)}` : ""}</span>
                {!shut && <span className="cc-go">{isOpen(t.state) ? actionText(t, n > 0) : "عرض الكشف"} ‹</span>}
              </span>
            </>
          );
          return <li key={`${c.id}:${t.week}`}>{shut ? <div>{body}</div> : <a href={sheetHref(c.id, t.week, t.state)} data-now={n > 0 || undefined}>{body}</a>}</li>;
        })}
      </ul>
      {searching && !shown.length && <Empty>لا حلقة بهذا الاسم هنا.</Empty>}
      {!active.length && <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>}
    </div>
  );
}

// ═══ أسبوع سابق ══════════════════════════════════════════════════

export function PastWeeks() {
  const { data, outbox } = useSync();
  if (!data) return null;
  // لا نعرض أسابيع قبل بدء العمل بالنظام، ولا أسبوعاً لم يكن فيه فرع من فروعه قد بدأ (R27)
  const first = data.submissions.reduce((a, s) => (s.weekStart < a ? s.weekStart : a), addWeeks(currentWeekStart(), -4));
  const weeks = Array.from({ length: WEEKS_KNOWN }, (_, i) => addWeeks(currentWeekStart(), -i - 1)).filter((w) => w >= first && liveCircles(data, w).length > 0);
  return (
    <div className="narrow">
      <PageHead back={href("")} title="أسابيع سابقة" sub="اختر الأسبوع لترى حلقاته." />
      <ul className="plain-list">
        {weeks.map((w) => {
          const left = liveCircles(data, w).filter((c) => isOpen(sheetState(data, outbox, c.id, w))).length;
          return <li key={w}><a href={href(`at/${w}`)}><b>{weekLabel(w)}</b>{left ? <span>بقي {arCount(left, CIRCLES)}</span> : <span data-tone="ok">✓ مكتمل</span>}</a></li>;
        })}
      </ul>
    </div>
  );
}

// ═══ ملفات Excel: اختيار الحلقة ══════════════════════════════════

export function PickExcel() {
  const { data, outbox, online } = useSync();
  const [excel, setExcel] = useState<number | null>(null);
  const week = currentWeekStart();
  if (!data) return null;
  return (
    <div className="narrow">
      <PageHead back={href("")} title="ملفات Excel" sub={`أدخل كشف الأسبوع بملف. اختر الحلقة. ${weekLabel(week)}`} />
      {!online && <Notice>العمل بملف Excel يحتاج اتصالاً.</Notice>}
      <ul className="plain-list">
        {data.circles.filter((c) => c.status === "active").map((c) => {
          const st = sheetState(data, outbox, c.id, week);
          return (
            <li key={c.id}>
              {isOpen(st) ? <button type="button" onClick={() => setExcel(c.id)}><Name c={c} /><span data-tone={STATE[st].tone}>{STATE[st].text}</span></button>
                : <a href={sheetHref(c.id, week, st)}><Name c={c} /><span data-tone={STATE[st].tone}>{STATE[st].text}</span></a>}
            </li>
          );
        })}
      </ul>
      {excel !== null && <ExcelPanel open onClose={() => setExcel(null)} circleId={excel} week={week}
        female={data.circles.find((c) => c.id === excel)?.gender === "female"}
        onDone={() => go(`report/week/${excel}/${week}`)} />}
    </div>
  );
}

// ═══ التقارير: كشوف الأسابيع ═════════════════════════════════════

const TABS: [string, string][] = [["sheets", "الكشوف"], ["period", "تقرير فترة"], ["monthly", "التقارير الشهرية"]];
export const SupervisorReportTabs = ({ current }: { current: "sheets" | "period" | "monthly" }) => <SubTabs items={TABS} current={current} label="أنواع التقارير" />;

export function Sheets({ week: w }: { week?: string }) {
  const { data, outbox } = useSync();
  const week = w ?? currentWeekStart();
  if (!data) return null;
  const weeks = Array.from({ length: WEEKS_KNOWN + 1 }, (_, i) => addWeeks(currentWeekStart(), -i));
  const rows = data.circles
    .map((c) => ({ c, state: sheetState(data, outbox, c.id, week), up: data.submissions.some((s) => s.circleId === c.id && s.weekStart === week) }))
    .filter((r) => r.up || r.state === "queued");
  return (
    <div className="narrow">
      <PageHead title="التقارير" />
      <SupervisorReportTabs current="sheets" />
      <WeekPicker value={week} oldest={weeks.at(-1)} onChange={(x) => go(`sheets/${x}`)} />
      <p className="sub">الكشوف التي رفعتها، للعرض والطباعة وطلب التعديل.</p>
      {rows.length ? (
        <ul className="plain-list">
          {rows.map(({ c, state }) => (
            <li key={c.id}><a href={href(`report/week/${c.id}/${week}`)}><Name c={c} /><span data-tone={STATE[state].tone}>{STATE[state].text}</span></a></li>
          ))}
        </ul>
      ) : <Empty>لم ترفع أي حلقة في {weekLabel(week)}.</Empty>}
    </div>
  );
}

// ═══ تقرير فترة (R25): أي فترة في حدود ما يضبطه مسؤول النظام ═══════════

export function SupervisorPeriod({ branch: b }: { branch?: string }) {
  const { data } = useSync();
  const [choice, setChoice] = useState<PeriodChoice>(() => savedChoice({ kind: "preset", preset: "month" }));
  if (!data) return null;
  const branches = data.branches.filter((x) => x.status === "active");
  const first = branches[0];
  // «period/c12» لحلقة، و«period/3» أو «period/b3» لفرع
  const scope = b?.startsWith("c") ? b : `b${b?.replace("b", "") || first?.id}`;
  const period = checkPeriod(choice, "supervisor", data.settings);
  return (
    <div className="narrow wide-table">
      <PageHead title="التقارير" />
      <SupervisorReportTabs current="period" />
      <ScopePicker role="supervisor" value={scope} onChange={(k) => replace(`period/${k}`)} />
      <PeriodPicker role="supervisor" value={choice} onChange={setChoice} />
      {first && !period.error && <RangeReport key={`${scope}/${period.weeks[0]}/${period.weeks.at(-1)}`} weeks={period.weeks} name={period.name} scopeKey={scope} role="supervisor" />}
    </div>
  );
}
