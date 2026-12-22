// خيارات الطالب من دفتر الحلقة: اتصل، عدّل، انقل، أخرج. كل خيار في عرضه، والنافذة واحدة.
import { useEffect, useState } from "react";
import { todayAtCenter } from "@alshifa/domain";
import { STUDENT_STATUS_LABELS, type Range, type StudentStatus } from "../circle-helpers";
import { api, errorText } from "../../lib/api";
import { Field, Notice, Segmented, Sheet } from "../../components/ui";
import { NavIcon, type IconName } from "../../components/Icon";
import { RangeEditor } from "../../components/RangePicker";

type View = "menu" | "data" | "transfer" | "leave";

export interface SheetProps {
  id: number; name: string; status: StudentStatus; enrolledOn: string; circleId: number; busy: boolean;
  guardianPhone: string; level: Range | null;
  onClose: () => void;
  onData: (body: { guardianPhone: string; baseline?: Range }) => void;
  onStatus: (s: StudentStatus) => void;
  onTransfer: (to: number, label: string) => void;
  onEnrolled: (date: string) => void;
}

const Act = ({ icon, text, tone, onClick }: { icon: IconName; text: string; tone?: "error"; onClick: () => void }) => (
  <button type="button" className="act-row" data-tone={tone} onClick={onClick}>
    <span className="decide-icon" data-tone={tone}><NavIcon name={icon} /></span><b>{text}</b>
  </button>
);

export function StudentSheet(p: SheetProps) {
  const [view, setView] = useState<View>("menu");
  const active = p.status === "regular" || p.status === "dropout";
  return (
    <Sheet open title={p.name} onClose={p.onClose}>
      {view !== "menu" && <button type="button" className="btn btn-quiet btn-sm" onClick={() => setView("menu")}>رجوع</button>}
      {view === "menu" && (
        <div className="act-list">
          {active ? (
            <>
              {p.guardianPhone && <a className="act-row" href={`tel:${p.guardianPhone}`}><span className="decide-icon"><NavIcon name="phone" /></span><b>اتصل بوليّ الأمر</b></a>}
              <Act icon="pen" text="عدّل البيانات" onClick={() => setView("data")} />
              <Act icon="swap" text="انقله إلى حلقة أخرى" onClick={() => setView("transfer")} />
              <Act icon="away" tone="error" text="أخرجه من الحلقة" onClick={() => setView("leave")} />
            </>
          ) : <Act icon="refresh" text="أعده إلى الحلقة" onClick={() => p.onStatus("regular")} />}
        </div>
      )}
      {view === "leave" && (
        <Segmented label="الحالة" value={null} onChange={p.onStatus}
          options={(["khatim", "left"] as StudentStatus[]).map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] }))} />
      )}
      {view === "data" && <DataPart {...p} />}
      {view === "transfer" && <TransferPart circleId={p.circleId} busy={p.busy} onTransfer={p.onTransfer} />}
    </Sheet>
  );
}

function DataPart({ id, enrolledOn, busy, guardianPhone, level, onData, onEnrolled }: SheetProps) {
  const [date, setDate] = useState(enrolledOn);
  const [phone, setPhone] = useState(guardianPhone);
  const [position, setPosition] = useState(level);
  const [err, setErr] = useState<string | null>(null);
  const [paths, setPaths] = useState<{ code: string; label: string; kind: string }[]>([]);
  const [pathCode, setPathCode] = useState("mushaf");
  const [pathStart, setPathStart] = useState<Range | null>(null);
  const [pathBusy, setPathBusy] = useState(false);
  useEffect(() => {
    api<{ items: { code: string; label: string; kind: string }[] }>("/memorization-paths")
      .then((r) => setPaths(r.items)).catch((e) => setErr(errorText(e)));
    api<{ path: { pathCode: string; startUnit: string | null; startNumber: number | null; startAyah: number | null; startPage: number | null } | null }>(`/students/${id}/memorization-path`)
      .then((r) => {
        if (r.path) setPathCode(r.path.pathCode);
        if (r.path?.startUnit === "surah" || r.path?.startUnit === "juz" || r.path?.startUnit === "page") {
          setPathStart({ unit: r.path.startUnit, from: r.path.startNumber ?? 1, to: r.path.startNumber ?? 1,
            ...(r.path.startAyah ? { fromAyah: r.path.startAyah, toAyah: r.path.startAyah } : {}) });
        }
      }).catch((e) => setErr(errorText(e)));
  }, [id]);
  return (
    <>
      {err && <Notice tone="error">{err}</Notice>}
      <h3 className="sheet-sub">البيانات</h3>
      <Field label="جوال ولي الأمر"><input className="input ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <RangeEditor label="موضعه الحالي في الحفظ" value={position} onChange={setPosition} />
      <button type="button" className="btn btn-quiet" disabled={busy}
        onClick={() => onData({ guardianPhone: phone, ...(position && position !== level ? { baseline: position } : {}) })}>حفظ البيانات</button>
      <h3 className="sheet-sub">مسار الحفظ</h3>
      <select className="input" value={pathCode} onChange={(e) => setPathCode(e.target.value)}>
        {paths.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
      </select>
      <RangeEditor label="نقطة البداية" value={pathStart} onChange={setPathStart} />
      <button type="button" className="btn btn-quiet" disabled={pathBusy} onClick={async () => {
        setPathBusy(true); setErr(null);
        try { await api(`/students/${id}/memorization-path`, { method: "PUT", body: { pathCode, start: pathStart } }); }
        catch (e) { setErr(errorText(e)); } finally { setPathBusy(false); }
      }}>حفظ مسار الحفظ</button>
      <h3 className="sheet-sub">تاريخ الالتحاق</h3>
      <div className="form-row">
        <input className="input" type="date" max={todayAtCenter()} value={date} aria-label="تاريخ الالتحاق" onChange={(e) => setDate(e.target.value)} />
        <button className="btn btn-quiet" disabled={busy || !date || date === enrolledOn} onClick={() => onEnrolled(date)}>حفظ التاريخ</button>
      </div>
    </>
  );
}

function TransferPart({ circleId, busy, onTransfer }: { circleId: number; busy: boolean; onTransfer: (to: number, label: string) => void }) {
  const [dir, setDir] = useState<{ id: number; name: string; branchName: string }[] | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<{ circles: { id: number; name: string; branchName: string }[] }>("/circles/directory")
      .then((r) => setDir(r.circles.filter((c) => c.id !== circleId))).catch((e) => setErr(errorText(e)));
  }, [circleId]);
  const choice = dir?.find((c) => c.id === to);
  return (
    <>
      {err && <Notice tone="error">{err}</Notice>}
      <select className="input" value={to ?? ""} onChange={(e) => setTo(Number(e.target.value) || null)} aria-label="الحلقة الجديدة">
        <option value="">اختر الحلقة الجديدة</option>
        {dir?.map((c) => <option key={c.id} value={c.id}>{c.name} · فرع {c.branchName}</option>)}
      </select>
      <button className="btn btn-primary" disabled={!choice || busy} onClick={() => choice && onTransfer(choice.id, `${choice.name} (فرع ${choice.branchName})`)}>نقل الطالب</button>
    </>
  );
}
