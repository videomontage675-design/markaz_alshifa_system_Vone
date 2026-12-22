// الكشوف الأولى (ق-02): «roster» قائمة الحلقات بلا كشف، و«roster/رقم» رفع كشف حلقة من Excel بمعاينة قبل الحفظ.
import { useState } from "react";
import { type Range, type RosterRowPreview } from "@alshifa/domain";
import { api, ApiFailure, download, errorText, uploadFile } from "../../lib/api";
import { refresh, useSync } from "../../lib/sync";
import { rangeText } from "../../lib/format";
import { href } from "../../lib/router";
import { NavIcon } from "../../components/Icon";
import { Notice, PageHead, Sheet } from "../../components/ui";
import { studentsCount } from "./BranchList";
import { RangeEditor } from "../../components/RangePicker";

// ─── الكشوف الأولى (ق-02) ─────────────────────────────────────
type RosterRow = RosterRowPreview & { confirmDuplicate: boolean; baseline: Range | null; unknownHifz: boolean };

const live = (s: { status: string }) => s.status === "regular" || s.status === "dropout";

/** كل الحلقات النشطة: ما بلا كشف أولاً، مجمّعة بالفرع. */
export function RosterList() {
  const { data } = useSync();
  if (!data) return null;
  const count = (id: number) => data.students.filter((s) => s.circleId === id && live(s)).length;
  const circles = data.circles.filter((c) => c.status === "active");
  const left = circles.filter((c) => !count(c.id));
  return (
    <div className="admin-page">
      <PageHead back={href("")} title="الكشوف الأولى" />
      <dl className="mr-kpis">
        <div><dd className="num">{circles.length - left.length}/{circles.length}</dd><dt>رُفع</dt></div>
        <div><dd className="num" data-tone={left.length ? "error" : undefined}>{left.length}</dd><dt>باقٍ</dt></div>
        <div><dd className="num">{data.branches.filter((b) => b.status === "active").length}</dd><dt>فروع</dt></div>
      </dl>
      {data.branches.filter((b) => circles.some((c) => c.branchId === b.id)).map((b) => (
        <section key={b.id} aria-label={`فرع ${b.name}`}>
          <h2 className="home-title">فرع {b.name}</h2>
          <ul className="decide-rows">
            {circles.filter((c) => c.branchId === b.id).sort((x, y) => Number(count(x.id) > 0) - Number(count(y.id) > 0)).map((c) => {
              const n = count(c.id);
              return (
                <li key={c.id}>
                  <a className="decide-row" href={href(n ? `circle/${c.id}` : `roster/${c.id}`)}>
                    <span className="decide-icon" data-tone={n ? "ok" : "warn"}><NavIcon name={n ? "check" : "sheet-up"} /></span>
                    <span className="decide-text"><b>{c.name}</b><small>{n ? studentsCount(n) : "لم يُرفع"}</small></span>
                    {n ? <NavIcon name="chev" /> : <span className="badge" data-tone="warn">ارفع</span>}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function Roster({ circleId }: { circleId: number }) {
  const { data } = useSync();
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

  if (!circle) return <Notice tone="error">الحلقة غير موجودة. <a href={href("roster")}>الكشوف الأولى</a></Notice>;
  const branch = data.branches.find((b) => b.id === circle.branchId);
  const existing = data.students.filter((s) => s.circleId === circleId && live(s)).length;
  return (
    <div className="admin-page">
      <PageHead back={href(`branches/${circle.branchId}/sheets`)} title={`الكشف الأول · ${circle.name}`} sub={`فرع ${branch?.name ?? ""}${existing ? ` · فيها ${studentsCount(existing)}` : ""}`} />
      <button type="button" className="btn btn-quiet" onClick={() => download(`/admin/roster/${circleId}/template.xlsx`).catch((e) => setMsg({ tone: "error", text: errorText(e) }))}>
        <NavIcon name="table" /> نزّل القالب</button>
      <label className="drop-zone" aria-disabled={busy}>
        <NavIcon name="sheet-up" />{busy ? "جارٍ الفحص…" : "اختر ملف Excel"}<small className="sub">.xlsx</small>
        <input type="file" accept=".xlsx" aria-label="ملف الكشف" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void preview(f); e.target.value = ""; }} />
      </label>
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>
      {rows && (
        <>
          <h2 className="home-title">قبل الحفظ <span className="num count-soft">({rows.length})</span></h2>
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
          <div className="save-bar"><button className="btn btn-primary" disabled={!ready || busy} onClick={commit}>احفظ الكشف ({studentsCount(rows.length)})</button></div>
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
    </div>
  );
}
