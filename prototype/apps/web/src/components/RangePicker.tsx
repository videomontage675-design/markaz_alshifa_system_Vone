// اختيار الحفظ والمراجعة بصيغة واحدة (أ-3، §6): الوحدة ثم «من» و«إلى»، بالاختيار والبحث بأول الحروف.
import { useMemo, useState } from "react";
import { JUZ_COUNT, searchSurahs, surahName, unitLabel, type Direction, type Range, type Unit } from "@alshifa/domain";
import { Segmented, Sheet } from "./ui";

/** قائمة السور ببحث بأول الحروف، أو شبكة الأجزاء. */
export function PositionSheet({ open, unit, title, value, onPick, onClose }: {
  open: boolean; unit: Unit; title: string; value: number | null; onPick: (n: number) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const results = useMemo(() => (unit === "surah" ? searchSurahs(q) : []), [q, unit]);
  const pick = (n: number) => { onPick(n); setQ(""); onClose(); };
  return (
    <Sheet open={open} title={title} onClose={() => { setQ(""); onClose(); }}>
      {unit === "surah" ? (
        <>
          <input className="input search" type="search" autoFocus placeholder="اكتب أول حروف السورة أو رقمها"
            value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث عن سورة" />
          <ul className="pick-list" role="listbox" aria-label="السور">
            {results.map((n) => (
              <li key={n}>
                <button type="button" role="option" aria-selected={value === n} data-on={value === n} onClick={() => pick(n)}>
                  <span className="num pick-n">{n}</span>{surahName(n)}
                </button>
              </li>
            ))}
            {!results.length && <li className="empty">لا سورة تبدأ بهذه الحروف.</li>}
          </ul>
        </>
      ) : (
        <div className="juz-grid" role="listbox" aria-label="الأجزاء">
          {Array.from({ length: JUZ_COUNT }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" role="option" aria-selected={value === n} data-on={value === n}
              className="num" onClick={() => pick(n)}>{n}</button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** محرر مدى واحد (حفظ أو مراجعة). allowNone: «لا مراجعة» (R14). */
export function RangeEditor({ label, value, onChange, allowNone, noneLabel = "لا مراجعة", direction, invalid }: {
  label: string; value: Range | null; onChange: (r: Range | null) => void; allowNone?: boolean; noneLabel?: string;
  direction?: Direction; invalid?: boolean;
}) {
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
  const [unit, setUnit] = useState<Unit>(value?.unit ?? "surah");
  const mode = value ? value.unit : allowNone ? "none" : unit;

  const setMode = (m: Unit | "none") => {
    if (m === "none") return onChange(null);
    setUnit(m);
    // تغيير الوحدة يمسح المدى ويفتح «من» مباشرة
    if (value?.unit !== m) { onChange(null); setPicking("from"); }
  };
  const apply = (end: "from" | "to", n: number) => {
    const u = value?.unit ?? unit;
    const cur = value && value.unit === u ? value : { unit: u, from: n, to: n };
    let next = { ...cur, [end]: n };
    // «إلى» لا يسبق «من»: نصحح بدل أن نرفض (R6)
    if (next.from > next.to) next = end === "from" ? { ...next, to: n } : { ...next, from: n };
    onChange(next);
    if (!value && end === "from") setPicking("to");
  };
  /** خطوة تقدم واحدة باتجاه الطالب: من البقرة تزيد «إلى»، ومن الناس تنقص «من». */
  const step = () => {
    if (!value || !direction) return;
    const max = value.unit === "surah" ? 114 : JUZ_COUNT;
    onChange(direction === "forward"
      ? { ...value, to: Math.min(max, value.to + 1) }
      : { ...value, from: Math.max(1, value.from - 1) });
  };

  const options = [
    { value: "surah" as const, label: "سورة" },
    { value: "juz" as const, label: "جزء" },
    ...(allowNone ? [{ value: "none" as const, label: noneLabel }] : []),
  ];
  const u = value?.unit ?? unit;
  return (
    <fieldset className="range" data-invalid={invalid}>
      <legend>{label}</legend>
      <Segmented label={`${label}: الوحدة`} value={mode as Unit | "none"} options={options} onChange={setMode} />
      {mode !== "none" && (
        <div className="range-ends">
          <button type="button" className="end" onClick={() => setPicking("from")} aria-label={`${label} من`}>
            <small>من</small>{value ? unitLabel(value.unit, value.from) : "اختر"}
          </button>
          <span aria-hidden className="arrow">←</span>
          <button type="button" className="end" onClick={() => setPicking("to")} aria-label={`${label} إلى`}>
            <small>إلى</small>{value ? unitLabel(value.unit, value.to) : "اختر"}
          </button>
          {direction && value && (
            <button type="button" className="btn btn-quiet btn-sm step" onClick={step}
              title={direction === "forward" ? "السورة التالية" : "السورة السابقة في المصحف"}>
              {u === "surah" ? "+ سورة" : "+ جزء"}
            </button>
          )}
        </div>
      )}
      <PositionSheet open={picking !== null} unit={u} title={`${label}: ${picking === "from" ? "من" : "إلى"}`}
        value={value ? (picking === "from" ? value.from : value.to) : null}
        onPick={(n) => apply(picking!, n)} onClose={() => setPicking(null)} />
    </fieldset>
  );
}
