// الطلاب عند المديرة: بحث بالاسم، وقوائم جاهزة لكل سؤال متكرر، وصفحة لكل طالب (ق-10).
import { useState } from "react";
import { fromToColumns, numbered, placeCells, isCounted, limitFor, missedWeek, monthLabel, spanText, STUDENT_STATUS_LABELS, weekLabel, type Fact, type PeriodChoice, type StudentDTO, type Workspace, type StudentHistoryDTO } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { useFetch } from "../lib/useFetch";
import { href, replace } from "../lib/router";
import { daySpan, rangeText, shortStamp } from "../lib/format";
import { findStudents } from "../lib/students";
import { absentStreak, isStuck, monthsOf, RISK_WEEKS, studentLists } from "../lib/student-lists";
import { answer, show, studentsPhrase } from "../lib/stats-answer";
import { enrolled, parseRangeKey, parseScope, type Measure, type Model } from "../lib/stats";
import { ModelGate, RangeGate } from "../components/ModelGate";
import { Share } from "../components/Share";
import { checkPeriod, PeriodPicker } from "../components/PeriodPicker";
import { Badge, Empty, Notice, PageHead } from "../components/ui";
import { NavIcon, type IconName } from "../components/Icon";

const place = (m: Model, s: StudentDTO) => {
  const c = m.circles.get(s.circleId);
  return { circle: c?.name ?? "", branch: m.boot.branches.find((b) => b.id === c?.branchId)?.name ?? "", teacher: m.boot.teachers.find((t) => t.id === c?.teacherId)?.fullName ?? "" };
};
const Row = ({ m, s }: { m: Model; s: StudentDTO }) => {
  const p = place(m, s);
  return <li><a href={href(`student/${s.id}`)}><b>{s.fullName}<small>{p.circle}، {p.branch}{!isCounted(s.status) && `، ${STUDENT_STATUS_LABELS[s.status]}`}</small></b><span aria-hidden>‹</span></a></li>;
};

const FOUND = 8;
/** يبقى البحث حين تعود المديرة من صفحة طالب. */
let lastSearch = "";

export function StudentsHome() {
  return <><PageHead title="الطلاب" /><ModelGate>{(m) => <Finder m={m} />}</ModelGate></>;
}

/** القوائم الهادئة تحت «الكل»، وما سواها «تحتاج متابعة». */
const CALM = new Set(["best", "all"]);
const LIST_ICON: Record<string, IconName> = { dropout: "away", risk: "clock", stuck: "book", noreview: "refresh", absent: "calendar", weak: "pen", best: "check", all: "person" };

function Finder({ m }: { m: Model }) {
  const [text, setText] = useState(lastSearch);
  const found = findStudents(m.boot.students, text);
  const active = found !== null, hits = found ?? [];
  const counted = enrolled(m, parseScope(m, "all"));
  const lists = studentLists(m);
  return (
    <div className="halves">
      <div className="half">
        <label className="field search-field"><span className="visually-hidden">ابحثي عن طالب</span>
          <NavIcon name="search" />
          <input className="input" type="search" autoComplete="off" placeholder="اكتبي جزءاً من الاسم" value={text} onChange={(e) => { lastSearch = e.target.value; setText(e.target.value); }} /></label>
        <div aria-live="polite">
          {active && <p className="sub">{hits.length ? `${studentsPhrase(hits.length)}${hits.length > FOUND ? `. هؤلاء أول ${FOUND}، أكملي الاسم لتقليلهم.` : ""}` : "لا يوجد طالب بهذا الاسم."}</p>}
        </div>
        {hits.length > 0 && <ul className="plain-list">{hits.slice(0, FOUND).map((s) => <Row key={s.id} m={m} s={s} />)}</ul>}
      </div>
      <div className="half">
        {[["تحتاج متابعة", lists.filter((l) => !CALM.has(l.key))], ["الكل", lists.filter((l) => CALM.has(l.key))]].map(([title, group]) => (
          <section key={title as string} aria-label={title as string}>
            <h2 className="group-title">{title as string}</h2>
            <ul className="decide-rows">
              {(group as typeof lists).map((l) => {
                const n = counted.filter(l.test).length;
                const tone = CALM.has(l.key) ? undefined : l.key === "dropout" || l.key === "risk" ? "error" : "warn";
                return (
                  <li key={l.key}><a className="decide-row" href={href(`students/${l.key}`)} title={l.about}>
                    <span className="decide-icon" data-tone={n ? tone : undefined}><NavIcon name={LIST_ICON[l.key] ?? "person"} /></span>
                    <span className="decide-text"><b>{l.title}</b></span>
                    <b className="num row-count" data-tone={n ? tone : undefined}>{n}</b>
                  </a></li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

const PAGE = 30;

/** students/<القائمة>/<النطاق>/<بنون أو بنات>. والقائمة جاهزة، أو شريحة من توزيع الإحصاء: by-attendance-month-2. */
export function StudentsList({ route }: { route: string[] }) {
  // شريحة من إحصاء فترة مختارة: by-attendance-r20261003.20261212-2
  const weeks = parseRangeKey(route[1]?.split("-")[2]);
  if (weeks) return <RangeGate weeks={weeks} name="فترة مختارة">{(m) => <ListView m={m} route={route} />}</RangeGate>;
  return <ModelGate>{(m) => <ListView m={m} route={route} />}</ModelGate>;
}

function ListView({ m, route }: { m: Model; route: string[] }) {
  const key = route[1]!;
  const scope = parseScope(m, route[2]);
  const gender = route[3] === "male" || route[3] === "female" ? route[3] : "both";
  const [limit, setLimit] = useState(PAGE);
  const path = (s: string, g: string) => `students/${key}/${s}/${g}`;

  let title: string, about: string, base: StudentDTO[];
  const ready = studentLists(m).find((l) => l.key === key);
  if (ready) {
    [title, about] = [ready.title, ready.about];
    base = enrolled(m, scope).filter(ready.test);
  } else {
    const [, measure, period, id] = key.split("-");
    const range = parseRangeKey(period) ? "custom" : period;
    const a = answer(m, measure as Measure, scope.key, range, undefined);
    // الشريحة قد تخلو في فرع آخر: اسمها من المركز كله
    const named = a.buckets.find((b) => b.id === Number(id)) ?? answer(m, measure, "all", range, undefined).buckets.find((b) => b.id === Number(id));
    if (!key.startsWith("by-") || !named) return <Notice>هذه القائمة غير موجودة. <a href={href("students")}>العودة إلى الطلاب</a></Notice>;
    title = `${a.def.label}: ${named.label}`;
    about = a.period ? (a.period.span ?? a.period.label) : a.def.about;
    base = (a.buckets.find((b) => b.id === Number(id))?.ids ?? []).flatMap((x) => m.students.get(x) ?? []);
  }
  const list = base.filter((s) => gender === "both" || s.gender === gender).sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));
  const branch = m.boot.branches.find((b) => b.id === scope.branchId);
  return (
    <div className="narrow">
      <PageHead back={href("students")} stepBack title={title} sub={about} />
      <div className="pick-two no-print">
        <label className="field"><span>الفرع</span>
          <select className="input" value={scope.branchId === null ? "all" : `b${scope.branchId}`} onChange={(e) => replace(path(e.target.value, gender))}>
            <option value="all">كل الفروع</option>
            {m.boot.branches.map((b) => <option key={b.id} value={`b${b.id}`}>{b.name}</option>)}
          </select></label>
        <label className="field"><span>بنون أو بنات</span>
          <select className="input" value={gender} onChange={(e) => replace(path(scope.key, e.target.value))}>
            <option value="both">الجميع</option><option value="male">بنون</option><option value="female">بنات</option>
          </select></label>
        {branch && <label className="field"><span>الحلقة</span>
          <select className="input" value={scope.key} onChange={(e) => replace(path(e.target.value, gender))}>
            <option value={`b${branch.id}`}>كل الحلقات</option>
            {m.boot.circles.filter((c) => c.branchId === branch.id).map((c) => <option key={c.id} value={`c${c.id}`}>{c.name}</option>)}
          </select></label>}
      </div>
      <section className="group">
        <h2 className="group-title" role="status">{list.length ? studentsPhrase(list.length) : "لا أحد في هذه القائمة"}</h2>
        <ul className="plain-list">{list.slice(0, limit).map((s) => <Row key={s.id} m={m} s={s} />)}</ul>
        {list.length > limit && <button className="btn btn-quiet" onClick={() => setLimit(limit + PAGE)}>اعرضي المزيد</button>}
      </section>
      {list.length > 0 && <Share doc={{
        title, sub: `${scope.key === "all" ? "كل الفروع" : scope.name}${gender === "both" ? "" : gender === "male" ? " · بنون" : " · بنات"}`, note: about,
        ...numbered({
          columns: ["اسم الطالب", "العمر", " الحلقة", " الفرع", "رقم هاتف ولي الأمر"],
          rows: list.map((s) => {
            const p = place(m, s);
            const age = s.birthYear ? show("age", new Date().getFullYear() - s.birthYear) : "—";
            return [s.fullName, age, p.circle, p.branch, s.guardianPhone ?? "—"];
          }),
        }),
        summary: `العدد: ${list.length}`,
      }} />}
    </div>
  );
}

// ═══ صفحة الطالب ══════════════════════════════════════════════════

const RECENT = 6;

export function StudentPage({ id, workspace, excel }: { id: number; workspace: Workspace; excel: boolean }) {
  const { data: boot } = useSync();
  const { data: full, error, staleAt } = useFetch<StudentHistoryDTO>(`/students/${id}/history`);
  const [all, setAll] = useState(false);
  // الفترة (R25): «كل الأسابيع» لمن لا حد لفترته، وإلا فالفترة داخل الحد الذي ضبطه المسؤول
  const limited = boot ? limitFor(workspace, boot.settings) !== null : true;
  const [choice, setChoice] = useState<PeriodChoice>(() => {
    // صفحة الطالب تُفتح على أوسع فترة متاحة: آخر 3 أشهر إن سمح الحد، وإلا هذا الشهر
    const wide: PeriodChoice = { kind: "preset", preset: "last3" };
    return boot && !checkPeriod(wide, workspace, boot.settings).error ? wide : { kind: "preset", preset: "month" };
  });
  const [everything, setEverything] = useState(!limited);
  if (!full || !boot) return error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ التحميل…</p>;
  const period = everything ? null : checkPeriod(choice, workspace, boot.settings);
  const inPeriod = period ? new Set(period.weeks) : null;
  const data = inPeriod ? { ...full, weeks: period!.error ? [] : full.weeks.filter((w) => inPeriod.has(w.weekStart)) } : full;
  const periodText = period && !period.error && period.weeks.length ? `${period.name}، ${spanText(period.weeks[0]!, period.weeks.at(-1)!, boot.settings.study_last_day)}` : "كل الأسابيع المسجلة";
  const s = data.student;
  const f = s.gender === "female";
  const grade = (c: string) => boot?.grades.find((g) => g.code === c)?.label ?? c;
  const facts: Fact[] = data.weeks.map((w) => ({ ...w, week: w.weekStart, studentId: id, reviewed: w.review !== null })).reverse();
  const streak = absentStreak(facts);
  const age = s.birthYear ? new Date().getFullYear() - s.birthYear : null;
  const state = s.status === "dropout" ? `${f ? "منقطعة" : "منقطع"}${streak > 1 ? `، وآخر ${streak} أسابيع غياب كامل دون عذر` : ""}.`
    : !isCounted(s.status) ? `الحالة: ${STUDENT_STATUS_LABELS[s.status]}${s.statusSince ? ` منذ ${shortDate(s.statusSince)}` : ""}.`
      : streak >= RISK_WEEKS ? `${f ? "غابت" : "غاب"} آخر ${streak === 2 ? "أسبوعين كاملين" : `${streak} أسابيع كاملة`} دون عذر.`
        : isStuck(facts) ? `${f ? "تحضر" : "يحضر"}، ولم يتقدّم ${f ? "حفظها" : "حفظه"} في آخر 3 أسابيع.` : null;
  const absence = (w: StudentHistoryDTO["weeks"][number]) => (w.absenceDays + w.excuseDays === 0 ? "0" : !w.absenceDays ? `${w.excuseDays} بعذر` : w.excuseDays ? `${w.absenceDays} + ${w.excuseDays} بعذر` : String(w.absenceDays));
  const of = ([a, b]: readonly [number, number]) => (b ? `${a} من ${b}` : "—");
  // آخر ما سُجّل: الأسابيع مرتبة من الأحدث
  const months = monthsOf(facts);
  const latest = full.weeks.length > 0;
  const lastHifz = full.weeks.find((w) => w.hifz)?.hifz ?? null;
  const lastGrade = full.weeks.find((w) => !missedWeek(w) && w.grade)?.grade ?? null;
  const lastDay = boot.settings.study_last_day;
  return (
    <div className="narrow wide-table">
      <PageHead back={href(`circle/${s.circleId}`)} stepBack title={s.fullName}
        sub={<>{s.circleName} · فرع {s.branchName}{age !== null && <> · نحو {show("age", age)}</>}</>} />
      {staleAt && <Notice>دون اتصال: آخر نسخة محفوظة ({shortStamp(staleAt)}).</Notice>}
      {state && <p className="state-strip" data-tone={s.status === "dropout" || streak >= RISK_WEEKS ? "error" : "warn"}>{state}</p>}
      {latest && (
        <dl className="mr-kpis">
          <div><dd className="num" dir="ltr">{months[0] ? show("attendance", months[0].attendance) : "—"}</dd><dt>الحضور{months[0] ? ` · ${monthLabel(months[0].month).split(" ")[0]}` : ""}</dt></div>
          <div><dd className="kpi-text">{lastHifz ? rangeText(lastHifz) : "—"}</dd><dt>آخر حفظ</dt></div>
          <div><dd className="kpi-text">{lastGrade ? grade(lastGrade) : "—"}</dd><dt>التقدير</dt></div>
        </dl>
      )}
      {s.guardianPhone && <a className="btn btn-quiet call-btn no-print" href={`tel:${s.guardianPhone}`}>اتصال بولي الأمر <span className="num ltr">{s.guardianPhone}</span></a>}
      <PeriodPicker role={workspace} value={choice} onChange={(c) => { setChoice(c); setEverything(false); }}
        allWeeks={limited ? undefined : { on: everything, pick: () => setEverything(true) }} />
      {data.weeks.length === 0 ? <Empty>{full.weeks.length ? "لا كشوف مرفوعة لهذا الاسم في هذه الفترة." : "لا كشوف مرفوعة لهذا الاسم بعد."}</Empty> : (
        <>
          <section className="group">
            <h2 className="group-title">حسب الشهر</h2>
            <div className="table-wrap"><table className="report">
              <thead><tr><th>الشهر</th><th>الحضور</th><th>تقدّم الحفظ</th><th>المراجعة</th></tr></thead>
              <tbody>{monthsOf(facts).slice(0, all ? undefined : 3).map((x) => (
                <tr key={x.month}><td>{monthLabel(x.month)}</td><td className="num">{show("attendance", x.attendance)}</td><td className="num">{of(x.advanced)}</td><td className="num">{of(x.reviewed)}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
          <section className="group">
            <h2 className="group-title">الأسابيع</h2>
            <ul className="mr-cards no-print">
              {data.weeks.slice(0, all ? undefined : RECENT).map((w) => (
                <li key={w.weekStart}>
                  <div className="mr-card-top"><b>{daySpan(w.weekStart, lastDay)}</b>
                    {missedWeek(w) ? <Badge tone="error">{f ? "غائبة" : "غائب"}</Badge> : w.grade && <Badge tone="ok">{grade(w.grade)}</Badge>}</div>
                  {!missedWeek(w) && <p>حفظ: <b>{rangeText(w.hifz)}</b> · مراجعة: <b>{rangeText(w.review, "لا")}</b></p>}
                  <small data-tone={w.absenceDays >= 3 ? "error" : undefined}>غياب {absence(w)}{w.circleName !== s.circleName && ` · ${w.circleName}`}{w.note && ` · ${w.note}`}</small>
                </li>
              ))}
            </ul>
            <div className="table-wrap mr-table"><table className="report">
              <thead><tr><th>الأسبوع</th><th>الحفظ</th><th>المراجعة</th><th>الغياب</th><th>التقدير</th></tr></thead>
              <tbody>{data.weeks.slice(0, all ? undefined : RECENT).map((w) => (
                <tr key={w.weekStart}>
                  <td>{weekLabel(w.weekStart).replace("أسبوع ", "")}{w.circleName !== s.circleName && <small className="cell-sub sub">{w.circleName}</small>}</td>
                  {missedWeek(w) ? <td colSpan={2} className="sub">{f ? "غابت" : "غاب"} الأسبوع كله</td> : <><td>{rangeText(w.hifz)}</td><td>{rangeText(w.review, "لا")}</td></>}
                  <td data-tone={w.absenceDays ? "warn" : undefined}>{absence(w)}</td><td>{missedWeek(w) ? "—" : grade(w.grade)}{w.note && <small className="cell-sub sub">{w.note}</small>}</td>
                </tr>
              ))}</tbody>
            </table></div>
            {!all && data.weeks.length > RECENT && <button className="btn btn-quiet" onClick={() => setAll(true)}>اعرض بقية أسابيع الفترة ({data.weeks.length - RECENT})</button>}
          </section>
        </>
      )}
      {data.transfers.length > 0 && (
        <section className="group">
          <h2 className="group-title">النقل بين الحلقات</h2>
          <ul className="pairs">{data.transfers.map((t, i) => <li key={i}><span>من {t.from} إلى {t.to}</span><span className="sub">{shortDate(t.on)}</span></li>)}</ul>
        </section>
      )}
      {data.weeks.length > 0 && <Share excel={excel} doc={{
        title: `سجل ${f ? "الطالبة" : "الطالب"}`, sub: `${s.fullName} · ${periodText}`, note: state ?? undefined,
        info: [["الفرع", s.branchName], ["الحلقة", s.circleName], ["المعلم", s.teacherName],
          ["الحالة", STUDENT_STATUS_LABELS[s.status]], ["العمر", age === null ? "—" : show("age", age)], ["الأسابيع المسجلة", data.weeks.length]],
        heading: "حسب الأسبوع",
        columns: ["الأسبوع", ...fromToColumns("الحفظ"), ...fromToColumns("المراجعة"), { group: "الأيام", title: "غياب" }, { group: "الأيام", title: "عذر" }, "التقدير", "ملاحظة"],
        rows: data.weeks.map((w) => [weekLabel(w.weekStart).replace("أسبوع ", ""),
          ...(missedWeek(w) ? ["غياب كامل", "", "", ""] : [...placeCells(w.hifz, "—"), ...placeCells(w.review)]), w.absenceDays, w.excuseDays, missedWeek(w) ? "—" : grade(w.grade), w.note ?? ""]),
        more: [
          ...(facts.length ? [{ heading: "حسب الشهر", columns: ["الشهر", "الحضور", "تقدّم الحفظ", "المراجعة"], rows: monthsOf(facts).map((x) => [monthLabel(x.month), show("attendance", x.attendance), of(x.advanced), of(x.reviewed)]) }] : []),
          ...(data.transfers.length ? [{ heading: "النقل بين الحلقات", columns: ["من", "إلى", "التاريخ"], rows: data.transfers.map((t) => [t.from, t.to, shortDate(t.on)]) }] : []),
        ],
      }} />}
    </div>
  );
}

const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("ar", { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" });
