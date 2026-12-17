// دائرة تقدّم صغيرة: «3/4»، أو ✓ حين يكتمل. الرقم داخلها يقول ما يقوله اللون.
export function Ring({ done, of }: { done: number; of: number }) {
  const full = of > 0 && done >= of;
  return <span className="ring" data-full={full || undefined} style={{ "--p": of ? (done / of) * 100 : 0 } as React.CSSProperties}><span className="num">{full ? "✓" : `${done}/${of}`}</span></span>;
}
