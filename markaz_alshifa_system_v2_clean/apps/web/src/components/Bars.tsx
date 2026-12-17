// صف لكل فرع أو حلقة أو طالب: الاسم والرقم، وتحتهما شريط. الرقم مكتوب دائماً، والخط العمودي هو المتوسط.
import type { ReactNode } from "react";

export interface BarRow { key: string; label: string; sub?: string; text: ReactNode; value: number | null; href?: string }

export function Bars({ rows, max, average }: { rows: BarRow[]; max: number; average?: number | null }) {
  const at = (v: number) => `${Math.min(100, Math.max(0, (v / (max || 1)) * 100))}%`;
  return (
    <ul className="bars">
      {rows.map((r) => {
        const body = (
          <>
            <span className="bar-name">{r.label}{r.sub && <small>{r.sub}</small>}</span>
            <b className="num">{r.text}</b>
            <span className="bar-track" aria-hidden>
              <span style={{ inlineSize: at(r.value ?? 0) }} />
              {average != null && <i style={{ insetInlineStart: at(average) }} />}
            </span>
          </>
        );
        return <li key={r.key}>{r.href ? <a className="bar-row" href={r.href}>{body}</a> : <div className="bar-row">{body}</div>}</li>;
      })}
    </ul>
  );
}
