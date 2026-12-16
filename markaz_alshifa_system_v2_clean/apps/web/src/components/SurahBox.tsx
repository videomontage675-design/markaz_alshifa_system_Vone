// قائمة السور في مكانها داخل البطاقة، ببحث بأول الحروف. لا نافذة تغطي الشاشة.
import { useId, useRef, useState } from "react";
import { ayahCount, JUZ_COUNT, searchSurahs, surahName } from "@alshifa/domain";

export interface Special { key: string; label: string; pick: () => void }
interface Item extends Special { note?: string }

export function SurahBox({ label, text, order, specials = [], onSurah, onJuz, disabled }: {
  label: string;
  /** المختار الآن. فارغ: لم يُختر */
  text: string;
  order: number[]; specials?: Special[];
  onSurah: (n: number) => void; onJuz?: (n: number) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);

  const items = (): Item[] => {
    const hits = q ? new Set(searchSurahs(q)) : null;
    const surahs = order.filter((n) => !hits || hits.has(n)).map((n): Item => ({ key: `s${n}`, label: surahName(n), note: `${ayahCount(n)} آية`, pick: () => onSurah(n) }));
    if (q) return surahs;
    return [...specials, ...surahs, ...(onJuz ? Array.from({ length: JUZ_COUNT }, (_, i): Item => ({ key: `j${i + 1}`, label: `الجزء ${i + 1}`, pick: () => onJuz(i + 1) })) : [])];
  };
  const list = open ? items() : [];
  const close = () => { setOpen(false); setQ(""); setAt(0); };
  const pick = (i: number) => { const x = list[i]; if (!x) return; x.pick(); close(); input.current?.blur(); };
  const move = (i: number) => {
    const n = Math.max(0, Math.min(list.length - 1, i));
    setAt(n);
    document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="sb">
      <input ref={input} role="combobox" aria-label={label} aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-${at}` : undefined} autoComplete="off" disabled={disabled}
        value={open ? q : text} placeholder={open ? "ابحث…" : "اختر السورة"}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={close} onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); move(at + 1); }
          else if (e.key === "ArrowUp") { e.preventDefault(); move(at - 1); }
          else if (e.key === "Enter") { e.preventDefault(); pick(at); }
          else if (e.key === "Escape") e.currentTarget.blur();
        }} />
      {open && (
        // الضغط على القائمة لا يُفقد الخانة تركيزها، فلا تُغلق قبل الاختيار
        <ul id={`${id}-list`} role="listbox" aria-label={label} onMouseDown={(e) => e.preventDefault()}>
          {list.map((x, i) => (
            <li key={x.key} id={`${id}-${i}`} role="option" aria-selected={i === at} data-special={!x.note || undefined} onClick={() => pick(i)}>
              <span>{x.label}</span>{x.note && <small className="num">{x.note}</small>}
            </li>
          ))}
          {!list.length && <li className="sb-none">لا سورة تبدأ بهذه الحروف.</li>}
        </ul>
      )}
    </div>
  );
}
