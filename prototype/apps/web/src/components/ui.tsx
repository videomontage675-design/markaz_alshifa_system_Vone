// عناصر الواجهة المشتركة. الاختيار لا الكتابة (§6)، وكل هدف لمس 48 بكسل على الأقل.
import { useEffect, useId, useRef, type ReactNode } from "react";

/** نافذة سفلية على الجوال، ووسطية على الحاسوب. تُغلق بزر الرجوع في لوحة المفاتيح (Esc). */
export function Sheet({ open, title, onClose, children, footer }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-body">
        <header className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="btn btn-quiet btn-sm" onClick={onClose}>إغلاق</button>
        </header>
        <div className="sheet-content">{open && children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** أرقام صغيرة بالاختيار: 0، 1، 2… (§6: «أزرار أرقام لا لوحة مفاتيح»). */
export function NumberChips({ label, value, max, onChange, tone }: {
  label: string; value: number; max: number; onChange: (n: number) => void; tone?: "warn";
}) {
  return (
    <div className="chips-field" role="radiogroup" aria-label={label}>
      <span className="chips-label">{label}</span>
      <div className="chips">
        {Array.from({ length: max + 1 }, (_, n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n}
            className="chip num" data-on={value === n} data-tone={tone}
            onClick={() => onChange(n)}>{n}</button>
        ))}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T | null; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          data-on={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "ok"; children: ReactNode }) {
  return <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "error"; children: ReactNode }) {
  return <span className="badge" data-tone={tone}>{children}</span>;
}

export function PageHead({ title, sub, actions, back }: { title: string; sub?: ReactNode; actions?: ReactNode; back?: string }) {
  return (
    <header className="page-head">
      {back && <a className="back" href={back}>رجوع</a>}
      <div className="page-head-row">
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  );
}

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; error?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && !error && <small className="hint">{hint}</small>}
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
