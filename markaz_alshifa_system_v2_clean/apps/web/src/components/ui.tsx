// عناصر الواجهة المشتركة. الاختيار لا الكتابة (§6)، وكل هدف لمس 48 بكسل على الأقل.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { canStepBack } from "../lib/router";
import { NavIcon } from "./Icon";

/** نافذة سفلية على الجوال، ووسطية على الحاسوب. تُغلق بزر الرجوع في لوحة المفاتيح (Esc). */
export function Sheet({ open, title, onClose, children, footer, className }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; className?: string;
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
    <dialog ref={ref} className={className ? `sheet ${className}` : "sheet"} aria-labelledby={id}
      onClose={(e) => { e.stopPropagation(); onClose(); }}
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

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "ok"; children: ReactNode }) {
  return <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "error"; children: ReactNode }) {
  return <span className="badge" data-tone={tone}>{children}</span>;
}

/** stepBack: صفحة يُوصل إليها من أماكن كثيرة، فيعود المستخدم من حيث جاء، وback لمن فتح رابطها مباشرة. */
export function PageHead({ title, sub, actions, back, backLabel = "رجوع", stepBack }: {
  title: string; sub?: ReactNode; actions?: ReactNode; back?: string; backLabel?: string; stepBack?: boolean;
}) {
  return (
    <header className="page-head" data-inner={back ? "" : undefined}>
      <div className="page-head-row">
        {back && <a className="back" href={back} aria-label={backLabel} title={backLabel}
          onClick={(e) => { if (stepBack && canStepBack()) { e.preventDefault(); history.back(); } }}><NavIcon name="back" /></a>}
        <div className="page-head-title">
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

// ═══ مكونات دعم القرار (docs/03-design/ux/design-system.md §5) ═══════════════════

/** التغيّر بالنقاط عن الأسبوع السابق: سهم + رقم + كلمة، لا لون وحده. */
export function Delta({ value, unit = "نقطة" }: { value: number | null; unit?: string }) {
  if (value === null) return null;
  const pts = Math.round(value * 100);
  if (pts === 0) return <span className="delta" data-dir="flat">كالأسبوع السابق</span>;
  const up = pts > 0;
  return (
    <span className="delta" data-dir={up ? "up" : "down"}>
      <span aria-hidden>{up ? "▲" : "▼"}</span> <span className="num">{Math.abs(pts)}</span> {unit} {up ? "ارتفاعاً" : "هبوطاً"}
    </span>
  );
}

/** مؤشر رئيسي واحد: التسمية، ثم القيمة الكبيرة، ثم ما يفسرها. */
export function Kpi({ label, value, of, tone, foot, href }: {
  label: string; value: ReactNode; of?: ReactNode; tone?: "ok" | "warn" | "error"; foot?: ReactNode; href?: string;
}) {
  const body = (
    <>
      <dt>{label}</dt>
      <dd className="num" data-tone={tone}>{value}{of !== undefined && <small>/{of}</small>}</dd>
      {foot && <dd className="kpi-foot">{foot}</dd>}
    </>
  );
  return href ? <a className="kpi" href={href}>{body}</a> : <div className="kpi">{body}</div>;
}

/** مقياس نسبة أفقي، مع النص دائماً. القيمة الفارغة «لم ترفع» لا صفر (R9). */
export function Meter({ value, low = 0.75, none = "لم ترفع" }: { value: number | null; low?: number; none?: string }) {
  if (value === null) return <span className="meter" data-empty="true"><span className="meter-text">{none}</span></span>;
  const pct = Math.round(value * 100);
  return (
    <span className="meter" data-tone={value < low ? "warn" : undefined}>
      <span className="meter-track" aria-hidden><span style={{ inlineSize: `${pct}%` }} /></span>
      <span className="meter-text num">{pct}%</span>
    </span>
  );
}

/** خط صغير لاتجاه الحضور عبر الأسابيع (الأقدم يميناً كقراءة السطر العربي). الأسبوع غير المرفوع فجوة لا صفر. */
export function Sparkline({ values, label }: { values: (number | null)[]; label: string }) {
  const w = 88, h = 28, pad = 3;
  const n = values.length;
  const x = (i: number) => w - pad - (i * (w - 2 * pad)) / Math.max(1, n - 1);
  // المجال من 50% (أو أدنى قيمة) إلى 100%: فرق 10 نقاط يُرى، والخط المنقط أعلاه هو 100%
  const known = values.filter((v): v is number => v !== null);
  const lo = Math.min(0.5, ...known.map((v) => v - 0.05));
  const y = (v: number) => h - pad - ((v - lo) / (1 - lo)) * (h - 2 * pad);
  const segs: string[] = [];
  let cur = "";
  values.forEach((v, i) => {
    if (v === null) { if (cur) segs.push(cur); cur = ""; return; }
    cur += `${cur ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
  });
  if (cur) segs.push(cur);
  const lastI = values.length - 1;
  const last = values[lastI];
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      <line x1={pad} x2={w - pad} y1={y(1)} y2={y(1)} className="spark-ref" />
      {segs.map((d, i) => <path key={i} d={d} />)}
      {last !== null && last !== undefined && <circle cx={x(lastI)} cy={y(last)} r={2.6} />}
    </svg>
  );
}

/** «يحتاج قرارك»: بنود مرتبة بالشدة، وكل بند جملة واحدة وفعل واحد. */
export function AttentionList({ items, empty }: {
  items: { id: string; tone: "error" | "warn" | "info"; title: string; detail?: string; href: string; action: string }[];
  empty: string;
}) {
  if (!items.length) return <p className="attention-empty" role="status"><span aria-hidden>✓</span> {empty}</p>;
  return (
    <ul className="attention">
      {items.map((i) => (
        <li key={i.id} data-tone={i.tone}>
          <span className="attention-mark" aria-hidden />
          <span className="attention-text">
            <span className="title">{i.title}</span>
            {i.detail && <span className="sub">{i.detail}</span>}
          </span>
          <a className="btn btn-quiet btn-sm" href={i.href}>{i.action}</a>
        </li>
      ))}
    </ul>
  );
}

/** تبويبات فرعية داخل قسم واحد (مستوى ثانٍ فقط، ولا ثالث). */
export function SubTabs({ items, current, label }: { items: [string, string][]; current: string; label: string }) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map(([path, text]) => (
        <a key={path} href={`#/${path}`} aria-current={path === current ? "page" : undefined}>{text}</a>
      ))}
    </nav>
  );
}

/** عنوان قسم داخل الصفحة، مع رابط اختياري في نهايته. */
export function SectionHead({ title, count, link }: { title: string; count?: number; link?: { href: string; label: string } }) {
  return (
    <div className="section-head">
      <h2>{title}{count !== undefined && <> <span className="num count-soft">({count})</span></>}</h2>
      {link && <a href={link.href}>{link.label}</a>}
    </div>
  );
}
