// نصوص أرقام تُعرض للمستخدم بالشكل نفسه في الخادم والجوال.

/** نسبة للعرض: 0.873 ← «87%»، وما لا قيمة له «—». */
export const percentText = (v: number | null | undefined, none = "—") => (v === null || v === undefined ? none : `${Math.round(v * 100)}%`);
