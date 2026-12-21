// اختيار فترة التقرير (R25، الشكل 1): خيارات جاهزة بلمسة، و«فترة أخرى» من تاريخ إلى تاريخ أو من شهر إلى شهر.
// الفترة الفعلية تُكتب بتاريخيها وعدد أسابيعها، وحد الدور يأتي من إعدادات مسؤول النظام.
import { useState } from "react";
import {
  currentMonth, limitFor, monthLabel, limitText, PERIOD_PRESETS, previousMonth, resolvePeriod, spanText, todayAtCenter, withinLimit,
  type PeriodChoice, type ResolvedPeriod, type Workspace,
} from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { arCount } from "../lib/insights";
import { Segmented } from "./ui";
import { NavIcon } from "./Icon";

const KEY = "report-period";
/** آخر فترة اختارها المستخدم على هذا الجهاز. */
export function savedChoice(fallback: PeriodChoice): PeriodChoice {
  try { const v = localStorage.getItem(KEY); return v ? (JSON.parse(v) as PeriodChoice) : fallback; } catch { return fallback; }
}
const remember = (c: PeriodChoice) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* لا تخزين: لا ضرر */ } };

export const weeksWord = (n: number) => arCount(n, { one: "أسبوع واحد", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً" });

/** الفترة بعد التحقق من حد الدور. */
export function checkPeriod(choice: PeriodChoice, role: Workspace, settings: Parameters<typeof resolvePeriod>[1] & Parameters<typeof limitFor>[1]): ResolvedPeriod {
  const p = resolvePeriod(choice, settings);
  const limit = limitFor(role, settings);
  if (!p.error && !withinLimit(p.weeks, limit)) return { ...p, error: `أطول فترة متاحة لك ${limitText(limit!)}. يغيّرها مسؤول النظام.` };
  return p;
}

/** allWeeks: زر «كل الأسابيع» (صفحة الطالب)، لمن لا حد لفترته. */
export function PeriodPicker({ role, value, onChange, allWeeks }: { role: Workspace; value: PeriodChoice; onChange: (c: PeriodChoice) => void; allWeeks?: { on: boolean; pick: () => void } }) {
  const { data } = useSync();
  const [custom, setCustom] = useState(value.kind !== "preset");
  const [mode, setMode] = useState<"dates" | "months">(value.kind === "months" ? "months" : "dates");
  const today = todayAtCenter();
  const [dates, setDates] = useState(value.kind === "dates" ? { from: value.from, to: value.to } : { from: `${today.slice(0, 8)}01`, to: today });
  const [months, setMonths] = useState(value.kind === "months" ? { from: value.from, to: value.to } : { from: currentMonth(), to: currentMonth() });
  if (!data) return null;
  const s = data.settings;
  const limit = limitFor(role, s);
  const pick = (c: PeriodChoice) => { remember(c); onChange(c); };
  const current = checkPeriod(value, role, s);
  const presets = PERIOD_PRESETS.filter((p) => p.key !== "school_year" || s.school_year_start);
  return (
    <div className="period-choose no-print">
      <div className="period-chips" role="group" aria-label="الفترة">
        {presets.map((p) => {
          const r = checkPeriod({ kind: "preset", preset: p.key }, role, s);
          const on = !custom && !allWeeks?.on && value.kind === "preset" && value.preset === p.key;
          return (
            <button key={p.key} type="button" className="pill" data-on={on} aria-pressed={on} disabled={!!r.error && r.weeks.length > 0}
              title={r.error ?? undefined} onClick={() => { setCustom(false); pick({ kind: "preset", preset: p.key }); }}>{p.label}</button>
          );
        })}
        {allWeeks && !limit && <button type="button" className="pill" data-on={allWeeks.on && !custom} aria-pressed={allWeeks.on && !custom} onClick={() => { setCustom(false); allWeeks.pick(); }}>كل الأسابيع</button>}
        <button type="button" className="pill" data-on={custom} aria-pressed={custom} onClick={() => setCustom(true)}>فترة أخرى…</button>
      </div>
      {custom && (
        <form className="period-custom" onSubmit={(e) => {
          e.preventDefault();
          pick(mode === "dates" ? { kind: "dates", ...dates } : { kind: "months", ...months });
        }}>
          <Segmented label="نوع الفترة" value={mode} onChange={setMode}
            options={[{ value: "dates", label: "من تاريخ إلى تاريخ" }, { value: "months", label: "من شهر إلى شهر" }]} />
          <div className="pick-two">
            {mode === "dates" ? (
              <>
                <label className="field"><span>من</span><input className="input ltr" lang="en-GB" type="date" max={today} value={dates.from} required onChange={(e) => setDates({ ...dates, from: e.target.value })} /></label>
                <label className="field"><span>إلى</span><input className="input ltr" lang="en-GB" type="date" max={today} value={dates.to} required onChange={(e) => setDates({ ...dates, to: e.target.value })} /></label>
              </>
            ) : (
              <>
                <label className="field"><span>من شهر</span><input className="input ltr" lang="en-GB" type="month" max={currentMonth()} value={months.from} required onChange={(e) => setMonths({ ...months, from: e.target.value })} /></label>
                <label className="field"><span>إلى شهر</span><input className="input ltr" lang="en-GB" type="month" max={currentMonth()} value={months.to} required onChange={(e) => setMonths({ ...months, to: e.target.value })} /></label>
              </>
            )}
          </div>
          <button className="btn btn-primary">اعرض التقرير</button>
        </form>
      )}
      {allWeeks?.on && !custom ? <div className="period-card" role="status"><span className="period-name">كل الأسابيع المسجلة</span></div> : <div className="period-card" role="status">
        {current.weeks.length > 0 && <span className="period-name">{current.name} · {weeksWord(current.weeks.length)}</span>}
        {current.weeks.length > 0 && <span className="period-dates">{spanText(current.weeks[0]!, current.weeks.at(-1)!, s.study_last_day)}</span>}
        {current.error && <span className="period-error">{current.error}</span>}
      </div>}
      {limit && <p className="hint">أطول فترة متاحة لك: {limitText(limit)}.</p>}
    </div>
  );
}

/** اختيار الشهر (R25): «هذا الشهر» و«الشهر الماضي» بلمسة، وأي شهر مضى بحقل الشهر. */
/** الشهر الماضي وهذا الشهر باسميهما، وأي شهر آخر من التقويم. */
export function MonthPicker({ value, onChange, disabled }: { value: string; onChange: (m: string) => void; disabled?: boolean }) {
  const cur = currentMonth(), last = previousMonth(cur);
  const other = value !== cur && value !== last;
  const name = (m: string) => monthLabel(m).split(" ")[0];
  return (
    <div className="period-chips no-print" role="group" aria-label="الشهر">
      {[last, cur].map((m) => (
        <button key={m} type="button" className="pill" data-on={value === m} aria-pressed={value === m} disabled={disabled} onClick={() => onChange(m)}>{name(m)}</button>
      ))}
      <label className="pill date-pill" data-on={other}>
        <NavIcon name="calendar" />
        <span>{other ? monthLabel(value) : "شهر آخر"}</span>
        <input type="month" lang="en-GB" max={cur} value={other ? value : ""} disabled={disabled} aria-label="شهر آخر: اختاري الشهر"
          onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* المتصفح يفتحه وحده */ } }}
          onChange={(e) => { if (e.target.value) onChange(e.target.value); }} />
      </label>
    </div>
  );
}
