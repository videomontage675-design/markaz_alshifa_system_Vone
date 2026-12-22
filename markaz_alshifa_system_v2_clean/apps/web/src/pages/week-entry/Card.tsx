// بطاقة الطالب في الإدخال الأسبوعي: مطوية سطراً واحداً، أو مفتوحة للتعديل، وسطر «من/إلى» للحفظ والمراجعة.
import { useEffect, useMemo, useRef, useState } from "react";
import { ayahCount, reachedLabel, surahName, wholeSurah, type Bootstrap, type Range } from "@alshifa/domain";
import { daysPhrase, rangeText, spanText } from "../../lib/format";
import {
  asEntry, ayahInput, CONFIRM_LESS, equalRange, missedDays, nextSurahs, notesOf, pickSpan, pickSurah, READY_NOTES, oneReview,
  stayed, surahOrder, toggleNote, withMissed, type DraftEntry,
} from "../../lib/entry";
import { NumberChips } from "../../components/ui";
import { NavIcon } from "../../components/Icon";
import { SurahBox, type Special } from "../../components/SurahBox";
import { absenceText } from "../../components/WeekSummary";
import type { Row } from "../WeekEntry";

/** سطر من حُفظ: «الفجر، مراجعة الشمس إلى الناس، جيد». */
export function summary(r: Row, grades: Bootstrap["grades"], female: boolean): string {
  const e = asEntry(r.entry);
  if (r.fullyAbsent) return absenceText(e, female);
  return [
    r.before && equalRange(e.hifz, stayed(r.before, r.s.direction)) ? (female ? "لم تتقدّم" : "لم يتقدّم") : spanText(e.hifz, ""),
    e.review ? `مراجعة ${spanText(e.review, "")}` : female ? "لم تراجع" : "لم يراجع",
    grades.find((g) => g.code === e.grade)?.label, missedDays(e) > 0 && absenceText(e, female),
  ].filter(Boolean).join("، ");
}

/** طالب واحد في الشاشة (التصميم المعتمد): الحضور، ثم الحفظ، ثم المراجعة، ثم التقدير، و«حفظ» ثابت أسفلها. */
export function Card({ r, female, meetingDays, grades, problem, prev, last, onEdit, onSave }: {
  r: Row; female: boolean; meetingDays: number; grades: Bootstrap["grades"]; problem: string | null;
  /** رابط الطالب السابق، أو صفحة الحلقة للأول */
  prev: { href: string; label: string }; last: boolean;
  onEdit: (e: DraftEntry) => void; onSave: () => void;
}) {
  const { entry: e, s, before } = r;
  const d = s.direction;
  const [more, setMore] = useState(false);
  const confirm = useRef<HTMLLabelElement>(null);
  useEffect(() => { if (problem === CONFIRM_LESS) confirm.current?.scrollIntoView({ block: "center" }); }, [problem]);
  const w = (m: string, f: string) => (female ? f : m);
  const missed = missedDays(e);
  const regressed = e.regressionConfirmed || r.issues.some((i) => i.code === "HIFZ_REGRESSED");
  const away = r.fullyAbsent && e.hifz !== null;
  const order = useMemo(() => surahOrder(before, d), [before, d]);
  const suggested = useMemo(() => oneReview(r.history, d), [r.history, d]);
  const near = nextSurahs(before, d, 2);
  const attend = (days: number, excused: boolean) => onEdit(withMissed(e, days, excused, meetingDays, s, r.history));
  const excusedOnly = e.excuseDays > 0 && !e.absenceDays;
  /** غياب وعذر معاً: تغيير عدد الأيام يُبقي أيام العذر كما هي */
  const setDays = (x: number) => {
    if (!(e.absenceDays > 0 && e.excuseDays > 0)) return attend(x, excusedOnly);
    const ex = Math.min(e.excuseDays, x);
    onEdit({ ...withMissed(e, x, false, meetingDays, s, r.history), absenceDays: x - ex, excuseDays: ex });
  };
  const last1 = r.history[0];
  const previous = [
    before && `الحفظ السابق: ${reachedLabel(before, d)}`,
    last1 && `المراجعة: ${last1.review ? spanText(last1.review, "") : w("لم يراجع", "لم تراجع")}`,
  ].filter(Boolean).join(" · ");

  return (
    <li id={`st-${s.id}`} className="one" data-current>
      <header>
        <h1>{r.name}</h1>
        <span>{s.status === "dropout" && `${w("منقطع", "منقطعة")}. `}{previous || "لا سجل سابق"}</span>
      </header>

      <div className="one-block">
        <b>الحضور</b>
        <div className="one-three" role="group" aria-label="الغياب">
          <button type="button" className="chip" aria-pressed={!missed} data-on={!missed} onClick={() => attend(0, false)}>{w("لم يغب", "لم تغب")}</button>
          <button type="button" className="chip" aria-pressed={e.absenceDays > 0} data-on={e.absenceDays > 0} onClick={() => attend(missed || 1, false)}>{w("غاب", "غابت")}</button>
          <button type="button" className="chip" aria-pressed={excusedOnly} data-on={excusedOnly} onClick={() => attend(missed || 1, true)}>بعذر</button>
        </div>
        {missed > 0 && meetingDays > 1 && (
          <div className="chips" role="radiogroup" aria-label="أيام الغياب">
            {Array.from({ length: meetingDays }, (_, i) => i + 1).map((x) => (
              <button key={x} type="button" role="radio" aria-checked={missed === x} className="chip" data-on={missed === x}
                onClick={() => setDays(x)}>{x === meetingDays ? "الأسبوع كله" : daysPhrase(x)}</button>
            ))}
          </div>
        )}
      </div>

      <RangeLine big label="الحفظ" disabled={away} value={e.hifz ?? undefined} order={order}
        same={before && { label: w("لم يتقدّم", "لم تتقدّم"), range: stayed(before, d) }}
        span={pickSpan("surah", near[0] ?? 114, near[1] ?? near[0] ?? 113)}
        onSurah={(x) => pickSurah(x, before, d)} onChange={(hifz) => onEdit({ ...e, hifz, regressionConfirmed: false })} />
      <RangeLine big label="المراجعة" fromStart disabled={away} value={e.review} order={order} suggested={suggested}
        same={{ label: w("لم يراجع", "لم تراجع"), range: null }}
        onSurah={wholeSurah} onChange={(review) => onEdit({ ...e, review })} />

      {regressed && !away && (
        <label ref={confirm} className="confirm" data-alert={problem === CONFIRM_LESS || undefined}>
          <input type="checkbox" checked={e.regressionConfirmed === true} onChange={(x) => onEdit({ ...e, regressionConfirmed: x.target.checked })} />
          الحفظ أقل من الأسبوع السابق ({rangeText(r.history[0]?.hifz)}). أؤكد أن هذا صحيح.
        </label>
      )}

      <div className="one-block">
        <b>التقدير</b>
        <div className="one-two" role="group" aria-label="التقدير">
          {grades.map((g) => <button key={g.code} type="button" className="chip" aria-pressed={e.grade === g.code} data-on={e.grade === g.code} onClick={() => onEdit({ ...e, grade: g.code })}>{g.label}</button>)}
        </div>
      </div>

      <button type="button" className="one-note" aria-expanded={more} onClick={() => setMore(!more)}>{e.note ? "ملاحظة ✓" : "+ ملاحظة"}</button>
      {more && (
        <div className="ec-more">
          <div className="chips">
            {READY_NOTES.map((x) => {
              const on = notesOf(e.note).includes(x);
              return <button key={x} type="button" className="chip chip-text" data-on={on} aria-pressed={on} onClick={() => onEdit({ ...e, note: toggleNote(e.note, x) })}>{x}</button>;
            })}
          </div>
          <input className="input" maxLength={200} aria-label="نص الملاحظة" placeholder="أو اكتب ملاحظة" value={e.note ?? ""} onChange={(x) => onEdit({ ...e, note: x.target.value })} />
          {missed > 1 && <NumberChips label={`كم يوماً بعذر، من ${daysPhrase(missed)}؟`} value={e.excuseDays} max={missed} onChange={(x) => onEdit({ ...e, excuseDays: x, absenceDays: missed - x })} />}
        </div>
      )}

      <div className="actionbar one-bar">
        {problem && problem !== CONFIRM_LESS && <p className="field-error actionbar-note" role="alert">{problem}</p>}
        <a className="btn btn-quiet one-prev" href={prev.href} aria-label={prev.label} onClick={() => window.scrollTo(0, 0)}><NavIcon name="back" /></a>
        <button type="button" className="btn btn-primary btn-big" onClick={onSave}>{last ? "حفظ" : "حفظ والتالي"}</button>
      </div>
    </li>
  );
}

/**
 * سطر الحفظ أو المراجعة، ببنية واحدة: السورة، ومن آية، وإلى آية، و«كامل السورة» بنقرة.
 * لا تقبل الخانة رقم آية ليس في السورة. و«أكثر من سورة» للحفظ وحده، وتجعل السطر: من سورة، إلى سورة.
 * والمراجعة سورة واحدة دائماً (ADR-0008، قاعدة 7). وما سُجّل قبلها من سورة إلى سورة يُعرض كما هو، و«سورة واحدة» تغيّره.
 */
export function RangeLine({ label, value, disabled, order, same, suggested, span, fromStart, big, onSurah, onChange }: {
  label: string; value: Range | null | undefined; disabled: boolean; order: number[];
  /** «لم يتقدّم» أو «لم يراجع» */
  same: { label: string; range: Range | null } | null;
  suggested?: Range | null;
  /** ما تبدأ به «أكثر من سورة». غائب: لا يُختار إلا سورة واحدة */
  span?: Range;
  /** «كامل السورة» من أولها دائماً (المراجعة). والحفظ يكمل من آيته */
  fromStart?: boolean;
  /** شكل صفحة الطالب عند المشرف: سطر لكل جزء بعناصر كبيرة */
  big?: boolean;
  onSurah: (n: number) => Range; onChange: (r: Range | null) => void;
}) {
  const isSame = value !== undefined && same !== null && equalRange(value, same.range);
  const several = !isSame && value?.unit === "surah" && value.from !== value.to ? value : null;
  const many = span ? several : null;
  const one = !isSame && value?.unit === "surah" && value.from === value.to ? value : null;
  const max = one ? ayahCount(one.from) : 0;
  const start = (!fromStart && one?.fromAyah) || 1;
  const whole = one !== null && one.toAyah === max && one.fromAyah === start;
  const text = value === undefined ? "" : isSame ? same!.label : one ? surahName(one.from) : spanText(value, "");
  /** المراجعة الكبيرة: «من/إلى» لا تظهر إلا لجزء من السورة */
  const [part, setPart] = useState(() => one !== null && one.toAyah !== undefined && !whole);
  const to = (n: number) => onChange({ ...one!, fromAyah: one!.fromAyah ?? 1, toAyah: n });
  const field = (what: string, v: number | undefined, change: (n: number | undefined) => void) => (
    <input className="num" inputMode="numeric" autoComplete="off" aria-label={`${label}: ${what}`} disabled={!one || disabled} value={v ?? ""}
      onFocus={(x) => x.target.select()} onKeyDown={(x) => { if (x.key === "Enter") x.currentTarget.blur(); }}
      onChange={(x) => { const k = ayahInput(x.target.value, one!.from); if (k !== null) change(k); }} />
  );
  const specials: Special[] = [
    ...(same ? [{ key: "same", label: same.label, pick: () => onChange(same.range) }] : []),
    ...(suggested ? [{ key: "suggested", label: `المتوقع: ${spanText(suggested, "")}`, pick: () => onChange(suggested) }] : []),
    ...(span ? [{ key: "many", label: "أكثر من سورة…", pick: () => onChange(span) }] : []),
  ];
  const pickWhole = () => { setPart(false); onChange({ ...one!, fromAyah: start, toAyah: max }); };
  const surah = (
    <SurahBox label={`${label}: السورة`} text={text} order={order} specials={specials} disabled={disabled}
      onSurah={(n) => { setPart(false); onChange(onSurah(n)); }} onJuz={(n) => onChange(pickSpan("juz", n, n))} />
  );
  const stepper = (
    <div className="ec-to">
      <button type="button" aria-label={`${label}: آية أقل`} disabled={disabled || !one?.toAyah || one.toAyah <= 1} onClick={() => to(one!.toAyah! - 1)}>−</button>
      {field("إلى آية", one?.toAyah, (n) => onChange({ ...one!, fromAyah: one!.fromAyah ?? 1, toAyah: n }))}
      <button type="button" aria-label={`${label}: آية أكثر`} disabled={disabled || !one || (one.toAyah ?? 0) >= max} onClick={() => to(one!.toAyah === undefined ? one!.fromAyah ?? 1 : one!.toAyah + 1)}>+</button>
    </div>
  );
  const severalBoxes = many && (
    <>
      <SurahBox label={`${label}: من سورة`} text={surahName(many.from)} order={order} disabled={disabled} onSurah={(n) => onChange(pickSpan("surah", n, many.to))} />
      <small>إلى</small>
      <SurahBox label={`${label}: إلى سورة`} text={surahName(many.to)} order={order} disabled={disabled} onSurah={(n) => onChange(pickSpan("surah", many.from, n))} />
    </>
  );
  const single = several && <button type="button" className="chip" disabled={disabled} onClick={() => onChange(onSurah(several.from))}>سورة واحدة</button>;
  const fields = (
    <div className="one-ayat">
      <label><small>من آية</small>{field("من آية", one?.fromAyah, (n) => onChange({ ...one!, fromAyah: n }))}</label>
      <div><small>إلى آية</small>{stepper}</div>
    </div>
  );

  if (big) {
    return (
      <div className="ec-line one-card" role="group" aria-label={label}>
        <div className="one-head">
          <b>{label}</b>
          {same && <button type="button" className="chip" aria-pressed={isSame} data-on={isSame} disabled={disabled} onClick={() => onChange(isSame ? onSurah(order[0]!) : same.range)}>{same.label}</button>}
        </div>
        {severalBoxes ?? surah}
        {fromStart ? (
          <>
            {one && (
              <div className="one-two">
                <button type="button" className="chip" aria-pressed={whole && !part} data-on={whole && !part} disabled={disabled} onClick={pickWhole}>كامل السورة</button>
                <button type="button" className="chip" aria-pressed={part} data-on={part} disabled={disabled} onClick={() => setPart(true)}>جزء منها</button>
              </div>
            )}
            {one && part && fields}
          </>
        ) : one && (
          <>
            {fields}
            <button type="button" className="chip one-whole" aria-pressed={whole} data-on={whole} disabled={disabled} onClick={pickWhole}>
              {start > 1 ? "إلى آخر السورة" : "كامل السورة"} · <span className="num">{max}</span>
            </button>
          </>
        )}
        {single}
      </div>
    );
  }

  return (
    <div className="ec-line" role="group" aria-label={label} data-many={many ? true : undefined}>
      <div className="ec-head">
        <b>{label}</b>{one && <small>آياتها <span className="num">{max}</span></small>}
        {one && <button type="button" aria-pressed={whole} disabled={disabled} onClick={pickWhole}>{whole && "✓ "}{start > 1 ? "إلى آخر السورة" : "كامل السورة"}</button>}
        {several && <button type="button" disabled={disabled} onClick={() => onChange(onSurah(several.from))}>سورة واحدة</button>}
      </div>
      {severalBoxes ?? (
        <>
          {surah}
          <small>من</small>
          {field("من آية", one?.fromAyah, (n) => onChange({ ...one!, fromAyah: n }))}
          <small>إلى</small>
          {stepper}
        </>
      )}
    </div>
  );
}
