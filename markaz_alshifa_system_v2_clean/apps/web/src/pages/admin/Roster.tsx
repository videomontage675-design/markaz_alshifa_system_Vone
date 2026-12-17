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
          {/* بطاقة لكل طالب (17 ديسمبر 2026): الجدول كان يتجاوز عرض الجوال، وعمود الأخطاء خارج الشاشة */}
          <ol className="roster-cards">{rows.map((r, i) => {
            const set = (p: Partial<RosterRow>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)));
            const errs = blocking(r);
            const unclear = Boolean(r.hifzText && !r.hifz);
            return (
              <li key={r.row} className="roster-card" data-tone={errs.length ? "error" : r.duplicateOf && !r.confirmDuplicate ? "warn" : undefined}>
                <div className="roster-card-top"><span className="roster-line num">{r.row}</span><strong>{r.fullName}</strong></div>
                <ul className="role-chips">
                  {r.birthYear && <li className="num">{r.birthYear}</li>}
                  {r.guardianPhone && <li className="num ltr">{r.guardianPhone}</li>}
                  <li>التحاق <span className="num">{r.enrolledOn ?? "اليوم"}</span></li>
                  {r.direction && <li>{r.direction === "backward" ? "من الناس" : "من البقرة"}</li>}
                  <li>{r.unknownHifz ? "الحفظ غير معروف" : rangeText(r.baseline, "بلا حفظ")}</li>
                </ul>
                {errs.length > 0 && <ul className="roster-errors">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
                {unclear && (
                  <div className="actions-row">
                    <button className="btn btn-quiet btn-sm" onClick={() => setPicking(i)}>اختر الحفظ</button>
                    <label className="check"><input type="checkbox" checked={r.unknownHifz} onChange={(e) => set({ unknownHifz: e.target.checked })} /> غير معروف</label>
                  </div>
                )}
                {r.duplicateOf && <label className="check roster-dup"><input type="checkbox" checked={r.confirmDuplicate} onChange={(e) => set({ confirmDuplicate: e.target.checked })} />
                  يوجد طالب بالاسم نفسه (رقمه <span className="num">{r.duplicateOf}</span>). طالب آخر، أضفه.</label>}
              </li>
            );
          })}</ol>
          {rows.some((r) => blocking(r).some((e) => !e.startsWith("لم يُفهم"))) && <Notice tone="error">في الكشف أخطاء تُصحَّح في الملف ثم يُرفع من جديد.</Notice>}
          <button className="btn btn-primary" disabled={!ready || busy} onClick={commit}>حفظ الكشف ({rows.length} طالب)</button>
          {picking !== null && (
            <Sheet open title={`حفظ ${rows[picking]!.fullName}`} onClose={() => setPicking(null)}>
              <p className="sub">في الملف: «{rows[picking]!.hifzText}»</p>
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
