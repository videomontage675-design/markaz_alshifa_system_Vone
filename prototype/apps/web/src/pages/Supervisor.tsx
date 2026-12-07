// شاشات المشرف حول الإدخال: البداية («ماذا أعمل الآن؟»)، وكشوف الأسابيع المرفوعة، و«أعمال أخرى».
import { useEffect, useState } from "react";
import { addWeeks, currentMonth, currentWeekStart, monthLabel, monthOfWeek, previousMonth, weekLabel, type CircleDTO, type MonthlyListItem } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { useFetch } from "../lib/useFetch";
import { draftKeys } from "../lib/store";
import { branchOf, sheetState, tasksOf, type SheetState } from "../lib/tasks";
import { studentsWord } from "../lib/format";
import { arCount, isPastDeadline } from "../lib/insights";
import { go, href } from "../lib/router";
import { Empty, Notice, PageHead, SubTabs } from "../components/ui";
import { ExcelPanel } from "./ExcelPanel";
import { deadlineText, WeekPicker } from "./Home";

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

export function SupervisorHome({ week: past }: { week?: string }) {
  const { data, outbox } = useSync();
  const week = past ?? currentWeekStart();
  const [drafts, setDrafts] = useState<Set<string>>(new Set());
  useEffect(() => { void draftKeys().then((k) => setDrafts(new Set(k)), () => undefined); }, [outbox]);
  const lastMonth = past ? monthOfWeek(past) : previousMonth(currentMonth());
  const monthly = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${lastMonth}`);
  if (!data) return null;

  // شهر معتمد لا يقبل أسبوعاً جديداً: نقولها قبل الإدخال لا بعده
  const monthStatus = (c: CircleDTO) => monthly.data?.items.find((i) => i.circleId === c.id && i.month === lastMonth)?.status;
  const closed = (c: CircleDTO) => Boolean(past) && monthStatus(c) === "approved";

  const hasDraft = (id: number) => drafts.has(`draft:${id}:${week}`);
  const tasks = tasksOf(data, outbox, week, hasDraft).filter((t) => !(t.state === "todo" && closed(t.circle)));
  const [next, ...later] = tasks;
  const active = data.circles.filter((c) => c.status === "active");
  const left = active.filter((c) => !closed(c) && isOpen(sheetState(data, outbox, c.id, week))).length;
  const returned = past ? [] : (monthly.data?.items ?? []).filter((i) => i.status === "returned");
  const others = [
    ...later.filter((t) => t.week !== week),
    ...active.map((circle) => ({ circle, week, state: sheetState(data, outbox, circle.id, week) })),
  ].filter((t) => !(next && t.circle.id === next.circle.id && t.week === next.week));

  const deadline = data.settings.upload_deadline;
  const late = isPastDeadline(week, deadline);
  const sub = (c: CircleDTO) => [
    branchOf(data, c),
    data.teachers.find((t) => t.id === c.teacherId)?.fullName,
    studentsWord(data.students.filter((s) => s.circleId === c.id && (s.status === "regular" || s.status === "dropout")).length, c.gender),
  ].filter(Boolean).join("، ");

  return (
    <div className="narrow">
      <PageHead back={past ? href("weeks") : undefined}
        title={left ? `بقي ${arCount(left, CIRCLES)}` : past ? `${weekLabel(week)} مكتمل` : "انتهيت من هذا الأسبوع"}
        sub={past ? left > 0 && weekLabel(week) : !left ? "رفعت كل حلقاتك. شكراً لك." : late ? <b className="late">انتهى موعد الرفع: {deadlineText(week, deadline)}</b> : <>آخر موعد: {deadlineText(week, deadline)}</>} />

      {returned.map((i) => (
        <Notice key={i.circleId} tone="warn">
          أعادت المديرة تقرير {i.circleName} لشهر {monthLabel(i.month)} بملاحظة.
          <a className="btn btn-quiet btn-sm" href={href(`month/${i.circleId}/${i.month}`)}>اقرأ الملاحظة</a>
        </Notice>
      ))}

      {next && (
        <section className="next-card">
          {next.state === "reopened" && <p className="say">سمحت المديرة بتعديل هذا الكشف. عدّله ثم ارفعه من جديد.</p>}
          {next.state === "fix" && <p className="say" data-tone="error">لم يُقبل هذا الكشف. افتحه لتعرف السبب.</p>}
          <div>
            <h2>{next.circle.name}</h2>
            <p className="sub">{next.week !== week && <b>{weekLabel(next.week)}، </b>}{sub(next.circle)}</p>
          </div>
          <a className="btn btn-primary btn-big" href={href(`week/${next.circle.id}/${next.week}`)}>
            {next.state === "reopened" ? "عدّل الكشف" : next.state === "fix" ? "افتح الكشف" : hasDraft(next.circle.id) ? "أكمل الإدخال" : "ابدأ الإدخال"}
          </a>
        </section>
      )}

      {others.length > 0 && (
        <ul className="plain-list">
          {others.map((t) => (
            <li key={`${t.circle.id}:${t.week}`}>
              {t.state === "todo" && closed(t.circle)
                ? <p><Name c={t.circle} /><span>لم تُرفع، واعتُمد تقرير الشهر</span></p>
                : <a href={sheetHref(t.circle.id, t.week, t.state)}>
                    <Name c={t.circle} extra={t.week !== week ? weekLabel(t.week) : undefined} />
                    <span data-tone={STATE[t.state].tone}>{t.state === "todo" && t.week === week && hasDraft(t.circle.id) ? "بدأتها" : STATE[t.state].text}</span>
                  </a>}
            </li>
          ))}
        </ul>
      )}
      {!active.length && <Notice>لا حلقات نشطة في فروعك بعد. يضيفها مسؤول النظام.</Notice>}

      {!past && active.length > 0 && (
        <details className="more">
          <summary>أعمال أخرى</summary>
          <ul className="plain-list">
            <li><a href={href("pick/students")}><b>إضافة طالب أو نقله</b></a></li>
            <li><a href={href("dropouts")}><b>الطلاب المنقطعون</b></a></li>
            <li><a href={href("weeks")}><b>أسبوع سابق</b></a></li>
            <li><a href={href("pick/excel")}><b>الإدخال بملف Excel</b></a></li>
          </ul>
        </details>
      )}
    </div>
  );
}

// ═══ أسبوع سابق ══════════════════════════════════════════════════

export function PastWeeks() {
  const { data, outbox } = useSync();
  if (!data) return null;
  const active = data.circles.filter((c) => c.status === "active");
  // لا نعرض أسابيع قبل بدء العمل بالنظام
  const first = data.submissions.reduce((a, s) => (s.weekStart < a ? s.weekStart : a), addWeeks(currentWeekStart(), -4));
  const weeks = Array.from({ length: WEEKS_KNOWN }, (_, i) => addWeeks(currentWeekStart(), -i - 1)).filter((w) => w >= first);
  return (
    <div className="narrow">
      <PageHead back={href("")} title="أسبوع سابق" sub="اختر الأسبوع لترى حلقاته." />
      <ul className="plain-list">
        {weeks.map((w) => {
          const left = active.filter((c) => isOpen(sheetState(data, outbox, c.id, w))).length;
          return <li key={w}><a href={href(`at/${w}`)}><b>{weekLabel(w)}</b>{left ? <span>بقي {arCount(left, CIRCLES)}</span> : <span data-tone="ok">✓ مكتمل</span>}</a></li>;
        })}
      </ul>
    </div>
  );
}

// ═══ اختيار حلقة لعمل آخر ════════════════════════════════════════

export function PickCircle({ purpose }: { purpose: "students" | "excel" }) {
  const { data, outbox, online } = useSync();
  const [excel, setExcel] = useState<number | null>(null);
  const week = currentWeekStart();
  if (!data) return null;
  const isExcel = purpose === "excel";
  return (
    <div className="narrow">
      <PageHead back={href("")} title={isExcel ? "الإدخال بملف Excel" : "إضافة طالب أو نقله"} sub={isExcel ? `اختر الحلقة. ${weekLabel(week)}` : "اختر حلقة الطالب."} />
      {isExcel && !online && <Notice>العمل بملف Excel يحتاج اتصالاً.</Notice>}
      <ul className="plain-list">
        {data.circles.filter((c) => c.status === "active").map((c) => {
          const st = sheetState(data, outbox, c.id, week);
          return (
            <li key={c.id}>
              {!isExcel ? <a href={href(`circle/${c.id}`)}><Name c={c} /></a>
                : isOpen(st) ? <button type="button" onClick={() => setExcel(c.id)}><Name c={c} /><span data-tone={STATE[st].tone}>{STATE[st].text}</span></button>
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

const TABS: [string, string][] = [["sheets", "كشوف الأسابيع"], ["monthly", "التقارير الشهرية"]];
export const SupervisorReportTabs = ({ current }: { current: "sheets" | "monthly" }) => <SubTabs items={TABS} current={current} label="أنواع التقارير" />;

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
      <WeekPicker value={week} weeks={weeks} onChange={(x) => go(`sheets/${x}`)} />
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
