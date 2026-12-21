// البيانات والإحصاء: سؤال واحد (عن ماذا؟ لمن؟ أي فترة؟) وجوابه مكتوباً، ثم تفصيله. ولمس أي سطر يفتح ما تحته.
import { numbered, type ReportSection } from "@alshifa/domain";
import { href, replace } from "../lib/router";
import { useState, type ReactNode } from "react";
import type { PeriodChoice } from "@alshifa/domain";
import { answer, measures, show } from "../lib/stats-answer";
import { periodTitle, rangeKey, type By, type Model } from "../lib/stats";
import { signals, type Signal } from "../lib/signals";
import { RangeGate } from "../components/ModelGate";
import { checkPeriod, PeriodPicker, savedChoice } from "../components/PeriodPicker";
import { useSync } from "../lib/sync";
import { useModel } from "../lib/useInsights";
import { Bars } from "../components/Bars";
import { Share } from "../components/Share";
import { PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";

const BY_LABEL: Record<By, string> = { branch: "بين الفروع", circle: "بين الحلقات والمعلمين", gender: "بين البنين والبنات", student: "بين الطلاب" };

/** الفترة يختارها المستخدم (R25)، و«يحتاج متابعة» يبقى عن الآن. */
export function Stats({ route }: { route: string[] }) {
  const { data } = useSync();
  const [choice, setChoice] = useState<PeriodChoice>(() => savedChoice({ kind: "preset", preset: "last_month" }));
  const { model: now } = useModel();
  if (!data) return null;
  const p = checkPeriod(choice, "manager", data.settings);
  const picker = <PeriodPicker role="manager" value={choice} onChange={setChoice} />;
  const alerts = now ? signals(now).filter((s) => s.section === "stats") : [];
  if (p.error) return <><PageHead title="الإحصاء" />{picker}</>;
  return (
    <RangeGate key={rangeKey(p.weeks)} weeks={p.weeks} name={p.name}>
      {(m) => <View m={m} route={route} picker={picker} alerts={alerts} />}
    </RangeGate>
  );
}

function View({ m, route, picker, alerts }: { m: Model; route: string[]; picker: ReactNode; alerts: Signal[] }) {
  const a = answer(m, route[1], route[2], "custom", route[4]);
  const { def, scope, period } = a;
  const k = def.key;
  const path = (p: { m?: string; s?: string; p?: string; by?: string }) =>
    `stats/${p.m ?? k}/${p.s ?? scope.key}/${p.p ?? period?.key ?? route[3] ?? m.main?.key ?? "month"}/${p.by ?? a.by}`;
  const branch = m.boot.branches.find((b) => b.id === scope.branchId);
  const teacher = scope.circle && m.boot.teachers.find((t) => t.id === scope.circle!.teacherId)?.fullName;
  const max = def.unit === "%" ? 1 : Math.max(1, a.highest?.value ?? 1);
  const extremes = a.rows.filter((r) => r.value !== null).length > 1;
  const single = k === "count" && scope.circle !== null;
  const word = k === "count" ? ["المجموع", "الأكبر", "الأصغر"] : ["المتوسط", "الأعلى", "الأقل"];
  // التغيّر بين آخر شهرين في الفترة، بالنقاط (للنسب فقط)
  const known = a.trend.filter((t) => t.value !== null);
  const [prevMonth, lastMonth] = def.unit === "%" && known.length > 1 ? [known.at(-2)!, known.at(-1)!] : [null, null];
  const change = prevMonth && lastMonth ? Math.round((lastMonth.value! - prevMonth.value!) * 100) : null;

  const sections: ReportSection[] = [
    ...(!single && a.rows.length ? [numbered({
      heading: a.by === "student" ? "الطلاب" : `المقارنة ${BY_LABEL[a.by]}`,
      columns: [a.by === "student" ? "الطالب" : a.by === "gender" ? "البنون والبنات" : a.by === "circle" ? "الحلقة" : "الفرع",
        ...(a.by === "circle" ? [scope.branchId === null ? "الفرع والمعلم" : "المعلم"] : []), def.title],
      rows: a.rows.map((r) => [r.label, ...(a.by === "circle" ? [r.sub ?? ""] : []), show(k, r.value)]),
    })] : []),
    ...(a.people > 0 ? [{ heading: "توزيع الطلاب", columns: ["الفئة", "عدد الطلاب", "النسبة"], rows: a.buckets.map((b) => [b.label, b.ids.length, `${Math.round((b.ids.length / a.people) * 100)}%`]) }] : []),
    ...(a.trend.length > 1 ? [{ heading: "التغيّر من شهر إلى شهر", columns: ["الشهر", def.title], rows: a.trend.map((t) => [t.label, show(k, t.value)]) }] : []),
  ];

  return (
    <>
      <PageHead title={scope.key === "all" ? "الإحصاء" : scope.name}
        back={scope.circle ? href(path({ s: `b${scope.branchId}`, by: "circle" })) : scope.key !== "all" ? href(path({ s: "all", by: "branch" })) : undefined}
        backLabel={scope.circle ? `كل حلقات ${branch?.name ?? ""}` : "كل الفروع"}
        sub={scope.circle && <>{teacher}، فرع {branch?.name}</>} />
      <div className="halves">
        <div className="half">
          <div className="pick-three no-print" role="group" aria-label="عن ماذا؟">
            {measures(m).map((d) => <button key={d.key} type="button" className="chip" data-on={d.key === k} aria-pressed={d.key === k} onClick={() => replace(path({ m: d.key }))}>{d.label}</button>)}
          </div>
          <div className="pick-scope no-print">
            <label className="field"><span className="visually-hidden">لمن؟</span>
              <select className="input" value={scope.key} onChange={(e) => replace(path({ s: e.target.value }))}>
                <option value="all">المركز كله</option>
                {m.boot.branches.filter((b) => b.status === "active" || b.id === scope.branchId).map((b) => <option key={b.id} value={`b${b.id}`}>فرع {b.name}</option>)}
                {branch && <optgroup label={`حلقات ${branch.name}`}>
                  {m.boot.circles.filter((c) => c.branchId === branch.id && (c.status === "active" || c.id === scope.circle?.id)).map((c) => <option key={c.id} value={`c${c.id}`}>{c.name}</option>)}
                </optgroup>}
              </select></label>
          </div>
          {period && picker}
          <section className="glance-card stat-card" aria-live="polite">
            <span className="week-name">{def.title}{a.value !== null && !single ? ` · ${word[0]}` : ""}{a.people > 0 ? ` · ${a.people} طالباً` : ""}</span>
            {a.value !== null && !single ? (
              <div className="stat-big">
                <b className="num" dir="ltr">{show(k, a.value)}</b>
                {change !== null && change !== 0 && <span className="badge" data-tone={change > 0 ? "ok" : "error"}>{change > 0 ? "▲" : "▼"} <span className="num">{Math.abs(change)}</span> {Math.abs(change) === 1 ? "نقطة" : Math.abs(change) === 2 ? "نقطتان" : Math.abs(change) <= 10 ? "نقاط" : "نقطة"}</span>}
              </div>
            ) : <p className="lead">{a.text}</p>}
            {prevMonth && <p>كان <span className="num" dir="ltr">{show(k, prevMonth.value)}</span> في {prevMonth.label}</p>}
            {a.value !== null && !single && extremes && (
              <dl className="month-stats">
                <div><dd className="num" dir="ltr">{show(k, a.highest!.value)}</dd><dt>{word[1]}</dt></div>
                <div><dd className="num" dir="ltr">{show(k, a.lowest!.value)}</dd><dt>{word[2]}</dt></div>
              </dl>
            )}
          </section>
          {a.people > 0 && (
            <section className="group">
              <h2 className="group-title">كيف يتوزع الطلاب؟</h2>
              <Bars max={a.people} rows={a.buckets.map((b) => ({
                key: String(b.id), label: b.label, value: b.ids.length, href: b.ids.length ? href(`students/by-${k}-${period ? rangeKey(period.weeks) : "now"}-${b.id}/${scope.key}`) : undefined,
                text: <>{b.ids.length} <small>({b.ids.length && b.ids.length / a.people < 0.005 ? "أقل من 1" : Math.round((b.ids.length / a.people) * 100)}%)</small></>,
              }))} />
            </section>
          )}
        </div>
        <div className="half">
          {a.trend.length > 1 && (
            <section className="group">
              <h2 className="group-title">التغيّر من شهر إلى شهر</h2>
              <Bars max={1} rows={a.trend.map((t) => ({ key: t.label, label: t.label, value: t.value, text: show(k, t.value) }))} />
            </section>
          )}
          {!single && a.rows.length > 0 && (
            <section className="group">
              <div className="section-head">
                <h2>{a.by === "student" ? "الطلاب" : "المقارنة"}</h2>
                {a.byOptions.length > 1 && <select className="input input-short no-print" aria-label="قارني" value={a.by} onChange={(e) => replace(path({ by: e.target.value }))}>
                  {a.byOptions.map((b) => <option key={b} value={b}>{BY_LABEL[b]}</option>)}
                </select>}
              </div>
              <Bars max={max} average={a.by === "gender" ? null : a.average} rows={a.rows.map((r) => ({
                key: r.key, label: r.label, sub: r.sub, value: r.value, text: show(k, r.value),
                href: r.link === "student" ? href(`student/${r.key}`) : r.link === "scope" ? href(path({ s: r.key, by: "circle" })) : undefined,
              }))} />
            </section>
          )}
          {scope.key === "all" && alerts.length > 0 && (
            <section className="no-print" aria-labelledby="st-alerts">
              <h2 id="st-alerts" className="group-title">يحتاج متابعة <span className="num count-soft">({alerts.length})</span></h2>
              <ul className="decide-rows">{alerts.map((x) => (
                <li key={x.id}><a className="decide-row" href={href(x.path)}>
                  <span className="decide-icon" data-tone="warn"><NavIcon name="chart" /></span>
                  <span className="decide-text"><b>{x.title}</b><small>{x.detail}</small></span>
                  <NavIcon name="chev" />
                </a></li>
              ))}</ul>
            </section>
          )}
          {a.rows.filter((r) => r.value !== null).length > 2 && !single && (
            <details className="more no-print">
              <summary>أرقام إحصائية أخرى</summary>
              <ul className="pairs">
                <li><span>الوسيط (القيمة التي في المنتصف)</span><b className="num">{show(k, a.median)}</b></li>
                <li><span>الفرق بين الأعلى والأقل</span><b className="num">{a.spread}</b></li>
                <li><span>عدد الطلاب في الحساب</span><b className="num">{k === "age" ? a.people - (a.buckets.find((b) => b.id === 3)?.ids.length ?? 0) : a.people}</b></li>
                {period && <li><span>كشوف لم تُرفع في الفترة</span><b className="num">{a.missingSheets}</b></li>}
              </ul>
            </details>
          )}
          <Share doc={{
            title: `إحصاء: ${def.title}`, sub: [scope.name, teacher, period && periodTitle(period)].filter(Boolean).join(" · "), note: a.text,
            info: a.value !== null && !single && extremes ? [[word[0]!, show(k, a.value)], [word[1]!, show(k, a.highest!.value)], [word[2]!, show(k, a.lowest!.value)]] : undefined,
            ...(sections[0] ?? { columns: [], rows: [] }), more: sections.slice(1),
          }} />
        </div>
      </div>
    </>
  );
}
