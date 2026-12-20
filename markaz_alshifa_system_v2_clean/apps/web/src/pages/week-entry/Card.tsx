// بطاقة الطالب في الإدخال الأسبوعي: مطوية سطراً واحداً، أو مفتوحة للتعديل، وسطر «من/إلى» للحفظ والمراجعة.
import { useMemo, useState } from "react";
import { ayahCount, reachedLabel, surahName, wholeSurah, type Bootstrap, type Range } from "@alshifa/domain";
import { daysPhrase, rangeText, spanText } from "../../lib/format";
import {
  asEntry, ayahInput, CONFIRM_LESS, equalRange, missedDays, nextSurahs, notesOf, pickSpan, pickSurah, READY_NOTES, oneReview,
  stayed, surahOrder, toggleNote, withMissed, type DraftEntry,
} from "../../lib/entry";
import { NumberChips } from "../../components/ui";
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

/** البطاقة كلها في مكان واحد: الاسم، ثم الحفظ، ثم المراجعة، ثم التقدير و«حفظ». لا نوافذ، ولا يتغير شكلها. */
export function Card({ r, n, female, meetingDays, grades, current, problem, onEdit, onSave }: {
  r: Row; n: number; female: boolean; meetingDays: number; grades: Bootstrap["grades"]; current: boolean; problem: string | null;
  onEdit: (e: DraftEntry) => void; onSave: () => void;
}) {
  const { entry: e, s, before } = r;
  const d = s.direction;
  const [more, setMore] = useState(false);
  const w = (m: string, f: string) => (female ? f : m);
  const missed = missedDays(e);
  const mixed = e.absenceDays > 0 && e.excuseDays > 0;
  const regressed = e.regressionConfirmed || r.issues.some((i) => i.code === "HIFZ_REGRESSED");
  const away = r.fullyAbsent && e.hifz !== null;
  const order = useMemo(() => surahOrder(before, d), [before, d]);
  const suggested = useMemo(() => oneReview(r.history, d), [r.history, d]);
  const near = nextSurahs(before, d, 2);
  const days = (x: number) => (x === meetingDays ? "الأسبوع كله" : daysPhrase(x));
  const all = Array.from({ length: meetingDays }, (_, i) => i + 1);
  const previousReview = r.history[0]
    ? r.history[0].review ? spanText(r.history[0].review, "") : w("لم يراجع", "لم تراجع")
    : "لا يوجد سجل سابق";

  return (
    <li id={`st-${s.id}`} tabIndex={-1} className="ec" data-current={current || undefined}>
      <header>
        <span className="ec-n num">{n}</span>
        <b>{r.name}</b>
        <select className="ec-select" aria-label="الغياب" data-on={missed > 0 || undefined} value={mixed ? "mixed" : `${missed}${e.excuseDays ? "e" : ""}`}
          onChange={(x) => { const v = x.target.value; onEdit(withMissed(e, parseInt(v, 10), v.endsWith("e"), meetingDays, s, r.history)); }}>
          <option value="0">{w("لم يغب", "لم تغب")}</option>
          {mixed && <option value="mixed" disabled>{absenceText(asEntry(e), female)}</option>}
          <optgroup label="دون عذر">{all.map((x) => <option key={x} value={x}>{w("غاب", "غابت")} {days(x)}</option>)}</optgroup>
          <optgroup label="بعذر">{all.map((x) => <option key={x} value={`${x}e`}>عذر {days(x)}</option>)}</optgroup>
        </select>
      </header>
      <p className="ec-prev">
        <span>{s.status === "dropout" && `${w("منقطع", "منقطعة")}. `}{before && <>الحفظ السابق: <b>{reachedLabel(before, d)}</b></>}</span>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>{e.note ? "ملاحظة ✓" : "ملاحظة"}</button>
      </p>
      <p className="ec-prev"><span>المراجعة السابقة: <b>{previousReview}</b></span></p>

      <RangeLine label="الحفظ" disabled={away} value={e.hifz ?? undefined} order={order}
        same={before && { label: w("لم يتقدّم", "لم تتقدّم"), range: stayed(before, d) }}
        span={pickSpan("surah", near[0] ?? 114, near[1] ?? near[0] ?? 113)}
        onSurah={(x) => pickSurah(x, before, d)} onChange={(hifz) => onEdit({ ...e, hifz, regressionConfirmed: false })} />
      <RangeLine label="المراجعة" fromStart disabled={away} value={e.review} order={order} suggested={suggested}
        same={{ label: w("لم يراجع", "لم تراجع"), range: null }}
        onSurah={wholeSurah} onChange={(review) => onEdit({ ...e, review })} />

      {regressed && !away && (
        <label className="confirm" data-alert={problem === CONFIRM_LESS || undefined}>
          <input type="checkbox" checked={e.regressionConfirmed === true} onChange={(x) => onEdit({ ...e, regressionConfirmed: x.target.checked })} />
          الحفظ أقل من الأسبوع السابق ({rangeText(r.history[0]?.hifz)}). أؤكد أن هذا صحيح.
        </label>
      )}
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
      {problem && problem !== CONFIRM_LESS && <p className="field-error" role="alert">{problem}</p>}
      <div className="ec-foot">
        <div className="ec-grades" role="group" aria-label="التقدير">
          {grades.map((g) => <button key={g.code} type="button" aria-pressed={e.grade === g.code} onClick={() => onEdit({ ...e, grade: g.code })}>{g.label}</button>)}
        </div>
        <button type="button" className="ec-save" onClick={onSave}>حفظ</button>
      </div>
    </li>
  );
}

/**
 * سطر الحفظ أو المراجعة، ببنية واحدة: السورة، ومن آية، وإلى آية، و«كامل السورة» بنقرة.
 * لا تقبل الخانة رقم آية ليس في السورة. و«أكثر من سورة» للحفظ وحده، وتجعل السطر: من سورة، إلى سورة.
 * والمراجعة سورة واحدة دائماً (ADR-0008، قاعدة 7). وما سُجّل قبلها من سورة إلى سورة يُعرض كما هو، و«سورة واحدة» تغيّره.
 */
export function RangeLine({ label, value, disabled, order, same, suggested, span, fromStart, onSurah, onChange }: {
  label: string; value: Range | null | undefined; disabled: boolean; order: number[];
  /** «لم يتقدّم» أو «لم يراجع» */
  same: { label: string; range: Range | null } | null;
  suggested?: Range | null;
  /** ما تبدأ به «أكثر من سورة». غائب: لا يُختار إلا سورة واحدة */
  span?: Range;
  /** «كامل السورة» من أولها دائماً (المراجعة). والحفظ يكمل من آيته */
  fromStart?: boolean;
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
  return (
    <div className="ec-line" role="group" aria-label={label} data-many={many ? true : undefined}>
      <div className="ec-head">
        <b>{label}</b>{one && <small>آياتها <span className="num">{max}</span></small>}
        {one && <button type="button" aria-pressed={whole} disabled={disabled} onClick={() => onChange({ ...one, fromAyah: start, toAyah: max })}>{whole && "✓ "}{start > 1 ? "إلى آخر السورة" : "كامل السورة"}</button>}
        {several && <button type="button" disabled={disabled} onClick={() => onChange(onSurah(several.from))}>سورة واحدة</button>}
      </div>
      {many ? (
        <>
          <SurahBox label={`${label}: من سورة`} text={surahName(many.from)} order={order} disabled={disabled} onSurah={(n) => onChange(pickSpan("surah", n, many.to))} />
          <small>إلى</small>
          <SurahBox label={`${label}: إلى سورة`} text={surahName(many.to)} order={order} disabled={disabled} onSurah={(n) => onChange(pickSpan("surah", many.from, n))} />
        </>
      ) : (
        <>
          <SurahBox label={`${label}: السورة`} text={text} order={order} specials={specials} disabled={disabled}
            onSurah={(n) => onChange(onSurah(n))} onJuz={(n) => onChange(pickSpan("juz", n, n))} />
          <small>من</small>
          {field("من آية", one?.fromAyah, (n) => onChange({ ...one!, fromAyah: n }))}
          <small>إلى</small>
          <div className="ec-to">
            <button type="button" aria-label={`${label}: آية أقل`} disabled={disabled || !one?.toAyah || one.toAyah <= 1} onClick={() => to(one!.toAyah! - 1)}>−</button>
            {field("إلى آية", one?.toAyah, (n) => onChange({ ...one!, fromAyah: one!.fromAyah ?? 1, toAyah: n }))}
            <button type="button" aria-label={`${label}: آية أكثر`} disabled={disabled || !one || (one.toAyah ?? 0) >= max} onClick={() => to(one!.toAyah === undefined ? one!.fromAyah ?? 1 : one!.toAyah + 1)}>+</button>
          </div>
        </>
      )}
    </div>
  );
}
