// شاشات المشرف: الرئيسية، و«حلقاتي» (كشوف الأسبوع)، وكشوف الأسابيع المرفوعة، واختيار حلقة لملف Excel.
import { Praise } from "../components/Praise";
import { useEffect, useState } from "react";
import { saturdayLabel, currentMonth, currentWeekStart, monthOfWeek, previousMonth, weekLabel, type CircleDTO, type MonthlyListItem, type PeriodChoice } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { liveCircles } from "../lib/live";
import { useFetch } from "../lib/useFetch";
import { draftKeys, loadDraft } from "../lib/store";
import { matchesCircle, openingBranch, SEARCH_FROM, sortSheets, type BranchChoice } from "../lib/circles";
import { branchOf, sheetState, tasksOf, type SheetState, type Task } from "../lib/tasks";
import { sectionCounts, SUPERVISOR_SECTIONS } from "../lib/sections";
import type { User } from "../lib/api";
import { daySpan, pct, studentsWord } from "../lib/format";
import { NavIcon, type IconName } from "../components/Icon";
import { Ring } from "../components/Ring";
import { arCount, isPastDeadline } from "../lib/insights";
import { href, replace } from "../lib/router";
import { ScopePicker } from "../components/ScopePicker";
import { Empty, Notice, PageHead } from "../components/ui";
import { Tiles } from "../components/Tiles";
import { OfflineBanner, OfflineSections } from "./SupervisorOffline";
import { WEEKDAYS } from "./Home";
import { RangeReport } from "./ManagerReports";
import { checkPeriod, PeriodPicker, savedChoice } from "../components/PeriodPicker";

export const isOpen = (s: SheetState) => s === "fix" || s === "reopened" || s === "todo";
export const sheetHref = (circleId: number, week: string, s: SheetState) => href(isOpen(s) ? `week/${circleId}/${week}` : `report/week/${circleId}/${week}`);

export const CIRCLES = { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة" };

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

// ═══ الرئيسية (التصميم المعتمد في لوحة المشرف، 21 ديسمبر 2026) ═════
// عبارة اليوم، ثم بطاقة الأسبوع وزر الحلقة التالية، ثم حلقات الأسبوع صفوفاً، ثم المهام.

/** ما يظهر في صف الحلقة: أيقونة ولون وكلمة الحال. */
const ROW: Record<SheetState | "doing", { icon: IconName; tone?: "ok" | "warn" | "error"; text: string }> = {
  doing: { icon: "pen", tone: "warn", text: "جارية" },
  todo: { icon: "book", text: "لم تبدأ" },
  fix: { icon: "pen", tone: "error", text: "تحتاج تصحيحاً" },
  reopened: { icon: "pen", tone: "warn", text: "مفتوحة للتعديل" },
  queued: { icon: "upload", tone: "warn", text: "بانتظار الإرسال" },
  asked: { icon: "clock", tone: "warn", text: "طُلب تعديلها" },
  done: { icon: "check", tone: "ok", text: "رُفعت" },
};
const ROW_ORDER: (SheetState | "doing")[] = ["fix", "reopened", "doing", "todo", "queued", "asked", "done"];
const HOME_ROWS = 3;

export function SupervisorHome({ user }: { user: User }) {
  const { online } = useSync();
  const work = useWeekWork();
  if (!work) return null;
  const { data, outbox, week, tasks, active, left, returned, hasDraft, roster, entered } = work;
  const next = tasks[0];
  const pending = outbox.filter((i) => !i.failed).length;
  const done = active.length - left;
  const deadline = data.settings.upload_deadline;
  const late = isPastDeadline(week, deadline);
  const counts = sectionCounts(data, tasks, returned.length);
  // ما أعادته المديرة يُفتح على موضعه
  const sections = SUPERVISOR_SECTIONS.map((s) => (s.key === "monthly" && returned[0]
    ? { ...s, path: returned.length === 1 ? `month/${returned[0].circleId}/${returned[0].month}` : `monthly/${returned[0].month}` } : s));

  const rows = active.map((c) => {
    const state = sheetState(data, outbox, c.id, week);
    const n = state === "todo" ? entered(c) : 0;
    return { c, state, n, total: roster(c).length, key: n ? "doing" as const : state };
  }).sort((a, b) => ROW_ORDER.indexOf(a.key) - ROW_ORDER.indexOf(b.key));
  const rowSub = (r: (typeof rows)[number]) => [
    branchOf(data, r.c),
    r.n ? `${r.n} من ${studentsWord(r.total, r.c.gender)}` : r.state === "done" ? null : studentsWord(r.total, r.c.gender),
  ].filter(Boolean).join(" · ");

  return (
    <div className="mgr-home">
      {online ? <Praise /> : <OfflineBanner />}

      {active.length > 0 ? (
        <section className="glance-card" aria-labelledby="this-week">
          <div className="glance-card-top">
            <span className="week-name">هذا الأسبوع · {daySpan(week, data.settings.study_last_day)}</span>
            {!online && pending > 0 ? <span className="badge" data-tone="warn">{pending} بانتظار الإرسال</span>
              : left > 0 && <span className="badge" data-tone={late ? "error" : "warn"}>{late ? "انتهى الموعد" : `الرفع حتى ${WEEKDAYS[deadline.weekday]}`}</span>}
          </div>
          <div className="glance-card-row">
            <Ring done={done} of={active.length} />
            <div>
              <h2 id="this-week">{!left ? "اكتمل هذا الأسبوع" : `بقيت ${arCount(left, CIRCLES)}`}</h2>
              {next && <p>{next.state === "fix" ? "تحتاج تصحيحاً" : next.state === "reopened" ? "مفتوحة للتعديل" : "التالية"}: {[next.circle.name, branchOf(data, next.circle), next.week !== week && weekLabel(next.week)].filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
          {next
            ? <a className="btn-gold" href={href(`week/${next.circle.id}/${next.week}`)}>{actionText(next, hasDraft(next.circle.id))} · {next.circle.name}</a>
            : <a className="glance-foot" href={href("sheets")}><span>كشوف هذا الأسبوع</span><NavIcon name="chev" /></a>}
        </section>
      ) : <NotStarted data={data} week={week} />}

      {!online && <OfflineSections queued={rows.filter((r) => r.state === "queued").map((r) => r.c.name)}
        entry={next ? `week/${next.circle.id}/${next.week}` : "circles"} roster={active[0] ? `circle/${(next?.circle ?? active[0]).id}` : null} />}
      {online && rows.length > 0 && (
        <section aria-labelledby="week-circles">
          <h2 id="week-circles" className="home-title">حلقات الأسبوع</h2>
          <ul className="decide-rows">
            {rows.slice(0, HOME_ROWS).map((r) => {
              const look = ROW[r.key];
              return (
                <li key={r.c.id}>
                  <a className="decide-row" href={sheetHref(r.c.id, week, r.state)}>
                    <span className="decide-icon" data-tone={look.tone}><NavIcon name={look.icon} /></span>
                    <span className="decide-text"><b>{r.c.name}</b><small>{rowSub(r)}</small></span>
                    <span className="badge" data-tone={look.tone}>{look.text}</span>
                  </a>
                </li>
              );
            })}
            {rows.length > HOME_ROWS && <li><a className="decide-row row-more" href={href("circles")}>{`كل الحلقات (${rows.length})`}</a></li>}
          </ul>
        </section>
      )}

      {online && <Tiles sections={sections} counts={counts} userId={user.id} title="المهام" />}
    </div>
  );
}

/** أول سطر في «إجراء سريع»: الحلقة التالية، وما أُدخل منها. لا شيء إن لم يبقَ عمل. */
export function NextEntry({ onGo }: { onGo: () => void }) {
  const work = useWeekWork();
  const next = work?.tasks[0];
  if (!work || !next) return null;
  const n = next.week === work.week && next.state === "todo" ? work.entered(next.circle) : 0;
  const sub = [next.circle.name, branchOf(work.data, next.circle), next.week !== work.week && weekLabel(next.week),
    n > 0 && `أدخلت ${n} من ${work.roster(next.circle).length}`].filter(Boolean).join(" · ");
  return (
    <a className="quick-next" href={href(`week/${next.circle.id}/${next.week}`)} onClick={onGo}>
      <span className="quick-icon"><NavIcon name="pen" /></span>
      <span className="decide-text"><b>{actionText(next, work.hasDraft(next.circle.id))}</b><small>{sub}</small></span>
      <NavIcon name="chev" />
    </a>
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

      {/* التصميم المعتمد: ما يحتاج إدخالاً أولاً، ثم ما رُفع. صف لكل حلقة، والتقدّم رقماً وشريطاً */}
      {[shown.filter((t) => isOpen(t.state) && !(t.state === "todo" && closed(t.circle))), shown.filter((t) => !isOpen(t.state) || (t.state === "todo" && closed(t.circle)))]
        .map((group, i) => group.length > 0 && (
          <section key={i} aria-labelledby={`cg${i}`}>
            <h2 id={`cg${i}`} className="home-title">{i ? "رُفعت" : "تحتاج إدخالاً"} <span className="num count-soft">({group.length})</span></h2>
            <ul className="decide-rows">
              {group.map((t) => {
                const c = t.circle, total = roster(c).length, n = inWeek(t);
                const shut = t.state === "todo" && closed(c);
                const rate = isOpen(t.state) ? null : data.submissions.find((s) => s.circleId === c.id && s.weekStart === t.week)?.attendanceRate;
                const look = ROW[n ? "doing" : t.state];
                const body = (
                  <>
                    <span className="decide-icon" data-tone={shut ? undefined : look.tone}><NavIcon name={look.icon} /></span>
                    <span className="decide-text">
                      <b>{c.name}</b>
                      <small>{[branch === null && branchOf(data, c), t.week !== week && weekLabel(t.week), teacher(c)].filter(Boolean).join(" · ")}</small>
                      {n > 0 && <span className="cc-bar" aria-hidden><span style={{ inlineSize: `${(n / total) * 100}%` }} /></span>}
                    </span>
                    {shut ? <span className="badge">اعتُمد الشهر</span>
                      : t.state === "todo" ? <b className="row-count num" aria-label={`أُدخل ${n} من ${total}`}>{n}/{total}</b>
                        : rate != null ? <span className="badge" data-tone="ok">الحضور {"\u2066"}{pct(rate)}{"\u2069"}</span>
                          : <span className="badge" data-tone={look.tone}>{look.text}</span>}
                  </>
                );
                return <li key={`${c.id}:${t.week}`}>{shut ? <div className="decide-row">{body}</div> : <a className="decide-row" href={sheetHref(c.id, t.week, t.state)}>{body}</a>}</li>;
              })}
            </ul>
          </section>
        ))}
      {searching && !shown.length && <Empty>لا حلقة بهذا الاسم هنا.</Empty>}
      {!active.length && <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>}
    </div>
  );
}

// ═══ أسبوع سابق ══════════════════════════════════════════════════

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
      <PageHead back={href("sheets")} title="تقرير فترة" />
      <ScopePicker role="supervisor" value={scope} onChange={(k) => replace(`period/${k}`)} />
      <PeriodPicker role="supervisor" value={choice} onChange={setChoice} />
      {first && !period.error && <RangeReport key={`${scope}/${period.weeks[0]}/${period.weeks.at(-1)}`} weeks={period.weeks} name={period.name} scopeKey={scope} role="supervisor" />}
    </div>
  );
}
