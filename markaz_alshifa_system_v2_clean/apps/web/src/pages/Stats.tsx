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
  if (p.error) return <><PageHead title="البيانات والإحصاء" />{picker}</>;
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
      <PageHead title={scope.key === "all" ? "البيانات والإحصاء" : scope.name}
        back={scope.circle ? href(path({ s: `b${scope.branchId}`, by: "circle" })) : scope.key !== "all" ? href(path({ s: "all", by: "branch" })) : undefined}
        backLabel={scope.circle ? `كل حلقات ${branch?.name ?? ""}` : "كل الفروع"}
        sub={scope.circle && <>{teacher}، فرع {branch?.name}</>} />
      {scope.key === "all" && alerts.length > 0 && (
        <details className="more no-print" open={!route[1]}>
          <summary>يحتاج متابعة ({alerts.length})</summary>
          <ul className="plain-list">{alerts.map((s) => <li key={s.id}><a href={href(s.path)}><b>{s.title}<small>{s.detail}</small></b><span aria-hidden>‹</span></a></li>)}</ul>
        </details>
      )}
      <div className="halves">
        <div className="half">
          <div className="pick-three no-print" role="group" aria-label="عن ماذا؟">
            {measures(m).map((d) => <button key={d.key} type="button" className="chip" data-on={d.key === k} aria-pressed={d.key === k} onClick={() => replace(path({ m: d.key }))}>{d.label}</button>)}
          </div>
          <div className="pick-two no-print">
            <label className="field"><span>لمن؟</span>
              <select className="input" value={scope.key} onChange={(e) => replace(path({ s: e.target.value }))}>
                <option value="all">المركز كله</option>
                {m.boot.branches.filter((b) => b.status === "active" || b.id === scope.branchId).map((b) => <option key={b.id} value={`b${b.id}`}>فرع {b.name}</option>)}
                {branch && <optgroup label={`حلقات ${branch.name}`}>
                  {m.boot.circles.filter((c) => c.branchId === branch.id && (c.status === "active" || c.id === scope.circle?.id)).map((c) => <option key={c.id} value={`c${c.id}`}>{c.name}</option>)}
                </optgroup>}
              </select></label>
          </div>
          {period && picker}
          <section className="next-card answer" aria-live="polite">
            <p className="lead">{a.text}</p>
            {a.value !== null && !single && extremes && (
              <dl className="three-figures">
                <div><dt>{word[0]}</dt><dd className="num">{show(k, a.value)}</dd></div>
                <div><dt>{word[1]}</dt><dd className="num">{show(k, a.highest!.value)}</dd></div>
                <div><dt>{word[2]}</dt><dd className="num">{show(k, a.lowest!.value)}</dd></div>
              </dl>
            )}
            <p className="sub">{def.about}</p>
          </section>
          {a.people > 0 && (
            <section className="group">
              <h2 className="group-title">كيف يتوزع الطلاب؟</h2>
              <Bars max={a.people} rows={a.buckets.map((b) => ({
                key: String(b.id), label: b.label, value: b.ids.length, href: b.ids.length ? href(`students/by-${k}-${period ? rangeKey(period.weeks) : "now"}-${b.id}/${scope.key}`) : undefined,
                text: <>{b.ids.length} <small>({b.ids.length && b.ids.length / a.people < 0.005 ? "أقل من 1" : Math.round((b.ids.length / a.people) * 100)}%)</small></>,
              }))} />
              {k === "grade" && <p className="sub">حسب آخر تقدير لكل طالب في الفترة.</p>}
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
              <p className="sub">{k === "count" ? "من الأكبر إلى الأصغر" : "من الأقل إلى الأعلى"}{a.by !== "gender" && a.average !== null && ". الخط العمودي هو المتوسط"}.{a.by !== "gender" && <span className="no-print"> المسي أي سطر لتفاصيله.</span>}</p>
              <Bars max={max} average={a.by === "gender" ? null : a.average} rows={a.rows.map((r) => ({
                key: r.key, label: r.label, sub: r.sub, value: r.value, text: show(k, r.value),
                href: r.link === "student" ? href(`student/${r.key}`) : r.link === "scope" ? href(path({ s: r.key, by: "circle" })) : undefined,
              }))} />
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
