// الإعداد: الكشوف الأولى (ق-02) من ملف Excel، بمعاينة قبل الحفظ.
import { useState } from "react";
import { type Range, type RosterRowPreview } from "@alshifa/domain";
import { api, ApiFailure, download, errorText, uploadFile } from "../../lib/api";
import { refresh, useSync } from "../../lib/sync";
import { rangeText } from "../../lib/format";
import { Notice, Sheet } from "../../components/ui";
import { RangeEditor } from "../../components/RangePicker";

// ─── الكشوف الأولى (ق-02) ─────────────────────────────────────
type RosterRow = RosterRowPreview & { confirmDuplicate: boolean; baseline: Range | null; unknownHifz: boolean };

export function Roster({ arg }: { arg?: string }) {
  const { data } = useSync();
  const [circleId, setCircleId] = useState(() => data?.circles.find((c) => c.id === Number(arg))?.id ?? 0);
  const [rows, setRows] = useState<RosterRow[] | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  if (!data) return null;
  const circle = data.circles.find((c) => c.id === circleId);

  const preview = async (file: File) => {
    setBusy(true); setMsg(null); setRows(null);
    try {
      const r = await uploadFile<{ rows: RosterRowPreview[] }>(`/admin/roster/${circleId}/preview`, file);
      setRows(r.rows.map((x) => ({ ...x, confirmDuplicate: false, baseline: x.hifz, unknownHifz: false })));
    } catch (e) { setMsg({ tone: "error", text: errorText(e) }); } finally { setBusy(false); }
  };
  const blocking = (r: RosterRow) => r.errors.filter((e) => !e.startsWith("لم يُفهم الحفظ") || (!r.baseline && !r.unknownHifz));
  const ready = rows && rows.every((r) => blocking(r).length === 0 && (!r.duplicateOf || r.confirmDuplicate));
  const commit = async () => {
    if (!rows) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ ids: number[] }>(`/admin/roster/${circleId}/commit`, {
        body: { rows: rows.map((x) => ({ fullName: x.fullName, birthYear: x.birthYear, guardianPhone: x.guardianPhone, enrolledOn: x.enrolledOn, direction: x.direction, baseline: x.unknownHifz ? null : x.baseline, confirmDuplicate: x.confirmDuplicate })) },
      });
      await refresh();
      setRows(null);
      setMsg({ tone: "ok", text: `حُفظ الكشف: ${r.ids.length} طالب بأرقام من ${Math.min(...r.ids)} إلى ${Math.max(...r.ids)}.` });
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof ApiFailure ? e.message : errorText(e) });
    } finally { setBusy(false); }
  };

  return (
    <section className="admin-section">
      <p className="sub">ارفع كشف كل حلقة من ملف Excel. يأخذ كل طالب رقماً فريداً، والاسم المكرر في الفرع لا يُحفظ حتى تؤكده، والحفظ المكتوب بنص حر يُحوَّل إلى الصيغة الموحدة، وما لا يُفهم تختاره بنفسك.</p>
      <div className="inline-form">
        <select className="input" value={circleId} onChange={(e) => { setCircleId(Number(e.target.value)); setRows(null); }} aria-label="الحلقة">
          <option value={0}>اختر الحلقة</option>
          {data.branches.map((b) => (
            <optgroup key={b.id} label={`فرع ${b.name}`}>
              {data.circles.filter((c) => c.branchId === b.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
        <button className="btn btn-quiet" disabled={!circle} onClick={() => download(`/admin/roster/${circleId}/template.xlsx`).catch((e) => setMsg({ tone: "error", text: errorText(e) }))}>تنزيل قالب الكشف</button>
        <label className="btn btn-primary file-btn" aria-disabled={!circle || busy}>
          رفع الكشف
          <input type="file" accept=".xlsx" disabled={!circle || busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void preview(f); e.target.value = ""; }} />
        </label>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {rows && (
        <>
          <h3 className="group-title">مراجعة الكشف قبل الحفظ: {circle?.name}</h3>
          <div className="table-wrap">
            <table className="report">
              <thead><tr><th>السطر</th><th>الاسم</th><th>الميلاد</th><th>الاتجاه</th><th>الحفظ</th><th>ملاحظات</th></tr></thead>
              <tbody>{rows.map((r, i) => {
                const set = (p: Partial<RosterRow>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)));
                const errs = blocking(r);
                return (
                  <tr key={r.row} data-tone={errs.length ? "error" : r.duplicateOf && !r.confirmDuplicate ? "warn" : undefined}>
                    <td className="num">{r.row}</td><td>{r.fullName}</td><td className="num">{r.birthYear ?? "—"}</td>
                    <td>{r.direction === "backward" ? "من الناس" : r.direction === "forward" ? "من البقرة" : "—"}</td>
                    <td>
                      {r.unknownHifz ? "غير معروف" : rangeText(r.baseline, "—")}
                      {r.hifzText && !r.hifz && <div className="sub">في الملف: «{r.hifzText}»</div>}
                      {r.hifzText && !r.hifz && <div className="actions-row">
                        <button className="btn btn-quiet btn-sm" onClick={() => setPicking(i)}>اختر</button>
                        <label className="check"><input type="checkbox" checked={r.unknownHifz} onChange={(e) => set({ unknownHifz: e.target.checked })} /> غير معروف</label>
                      </div>}
                    </td>
                    <td>
                      {errs.map((e) => <div key={e} className="field-error">{e}</div>)}
                      {r.duplicateOf && <label className="check"><input type="checkbox" checked={r.confirmDuplicate} onChange={(e) => set({ confirmDuplicate: e.target.checked })} />
                        يوجد طالب بالاسم نفسه (رقمه {r.duplicateOf}). طالب آخر، أضفه.</label>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {rows.some((r) => blocking(r).some((e) => !e.startsWith("لم يُفهم"))) && <Notice tone="error">في الكشف أخطاء تُصحَّح في الملف ثم يُرفع من جديد.</Notice>}
          <button className="btn btn-primary" disabled={!ready || busy} onClick={commit}>حفظ الكشف ({rows.length} طالب)</button>
          {picking !== null && (
            <Sheet open title={`حفظ ${rows[picking]!.fullName}`} onClose={() => setPicking(null)}>
              <p className="sub">في الملف: «{rows[picking]!.hifzText}». اختر ما يقابله:</p>
              <RangeEditor label="الحفظ" value={rows[picking]!.baseline}
                onChange={(baseline) => setRows(rows.map((x, j) => (j === picking ? { ...x, baseline, unknownHifz: false } : x)))} />
              <button className="btn btn-primary" onClick={() => setPicking(null)}>تم</button>
            </Sheet>
          )}
        </>
      )}
    </section>
  );
}
