// «الفروع في النظام» (R27): المديرة تحدد بداية كل فرع، وتعلن متى يصير تقرير النظام هو الرسمي.
// لا تواريخ ثابتة ولا مدد: كل شيء بيدها، والقيد الوحيد من الخادم: البداية لا تقع بعد أسبوع مرفوع.
import { useState } from "react";
import {
  addWeeks, branchStage, currentWeekStart, saturdayLabel, BRANCH_STAGE_LABELS,
  type BranchDTO, type BranchStage, type IsoDate,
} from "@alshifa/domain";
import { api, errorText } from "../lib/api";
import { updateData, useSync } from "../lib/sync";
import { href } from "../lib/router";
import { Notice, PageHead, Sheet } from "../components/ui";

const GROUPS: { stage: BranchStage | "scheduled"; title: string; hint: string }[] = [
  { stage: "comparing", title: "في المقارنة", hint: "يُرفع في النظام، ويبقى تقرير واتساب حتى تعلني أن تقرير النظام رسمي." },
  { stage: "official", title: "تقريرها رسمي", hint: "تقرير النظام هو المعتمد، ولا حاجة لتقرير واتساب." },
  { stage: "scheduled", title: "موعدها قادم", hint: "حُدد يوم البداية، ولا رفع قبله." },
  { stage: "not_started", title: "لم تبدأ", hint: "لم يُحدد لها يوم بداية بعد." },
];

/** مرحلة الفرع كما تراها المديرة: «لم يبدأ» قسمان، ما له موعد قادم وما لا موعد له. */
export const groupOf = (b: Pick<BranchDTO, "liveFrom" | "officialAt">, week: IsoDate) => {
  const s = branchStage(b, week);
  return s === "not_started" && b.liveFrom ? "scheduled" : s;
};

/** سطر الحالة الصغير في صفحة الفرع. */
export function launchLine(b: Pick<BranchDTO, "liveFrom" | "officialAt">, week: IsoDate): string {
  const g = groupOf(b, week);
  if (g === "not_started") return "لم يبدأ في النظام بعد";
  if (g === "scheduled") return `يبدأ في النظام ${saturdayLabel(b.liveFrom!)}`;
  return `${BRANCH_STAGE_LABELS[g]} · منذ ${saturdayLabel(b.liveFrom!)}`;
}

export function LaunchPage() {
  const { data } = useSync();
  const [editing, setEditing] = useState<BranchDTO | null>(null);
  const [confirming, setConfirming] = useState<BranchDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  if (!data) return null;

  const week = currentWeekStart();
  const branches = data.branches.filter((b) => b.status === "active");
  const live = branches.filter((b) => ["comparing", "official"].includes(groupOf(b, week))).length;

  const save = (b: BranchDTO) => updateData((d) => ({ ...d, branches: d.branches.map((x) => (x.id === b.id ? { ...x, ...b } : x)) }));
  const run = async (path: string, body: unknown, ok: (b: BranchDTO) => string) => {
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ branch: BranchDTO }>(path, { method: "PUT", body });
      save(r.branch);
      setMsg({ tone: "ok", text: ok(r.branch) });
      return true;
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="narrow">
      <PageHead back={href("")} title="الفروع في النظام"
        sub={<>بدأ {live} من {branches.length} · الموعد ومتى يصبح التقرير رسمياً بيدك</>} />
      <div className="launch-meter" aria-hidden="true"><span style={{ inlineSize: `${branches.length ? (live / branches.length) * 100 : 0}%` }} /></div>
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>

      {GROUPS.map((g) => {
        const list = branches.filter((b) => groupOf(b, week) === g.stage);
        if (!list.length) return null;
        return (
          <section key={g.stage} className="launch-group">
            <h2>{g.title} <span className="num count-soft">({list.length})</span></h2>
            <p className="sub">{g.hint}</p>
            <ul className="plain-list">
              {list.map((b) => (
                <li key={b.id}>
                  <div className="launch-row">
                    <a href={href(`branch/${b.id}`)}><b>فرع {b.name}</b>
                      <small>{b.liveFrom ? `${g.stage === "scheduled" ? "يبدأ" : "منذ"} ${saturdayLabel(b.liveFrom)}` : "بلا موعد"}</small></a>
                    {g.stage === "comparing" && (
                      <span className="launch-actions">
                        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => { setMsg(null); setConfirming(b); }}>رسمي الآن</button>
                        <button className="btn btn-quiet btn-sm" disabled={busy} onClick={() => { setMsg(null); setEditing(b); }}>تعديل</button>
                      </span>
                    )}
                    {g.stage === "official" && (
                      <span className="launch-actions">
                        <button className="btn btn-quiet btn-sm" disabled={busy}
                          onClick={() => void run(`/branches/${b.id}/official`, { official: false }, (x) => `عاد فرع ${x.name} إلى المقارنة.`)}>رجوع للمقارنة</button>
                      </span>
                    )}
                    {g.stage === "scheduled" && <button className="btn btn-quiet btn-sm" disabled={busy} onClick={() => { setMsg(null); setEditing(b); }}>تعديل</button>}
                    {g.stage === "not_started" && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => { setMsg(null); setEditing(b); }}>حدّدي البداية</button>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <Sheet open={!!confirming} title={`تقرير فرع ${confirming?.name ?? ""} رسمي الآن؟`} onClose={() => setConfirming(null)}
        footer={<>
          <button className="btn btn-primary" disabled={busy}
            onClick={async () => { if (confirming && await run(`/branches/${confirming.id}/official`, { official: true }, (x) => `صار تقرير النظام هو الرسمي لفرع ${x.name}، ووصل الخبر إلى المشرفين.`)) setConfirming(null); }}>
            نعم، رسمي الآن</button>
          <button className="btn btn-quiet" onClick={() => setConfirming(null)}>ليس بعد</button>
        </>}>
        {msg?.tone === "error" && <Notice tone="error">{msg.text}</Notice>}
        <p>يتوقف تقرير واتساب لهذا الفرع، ويُعتمد ما في النظام. يصل الخبر إلى مشرفي الفرع، ويمكنك الرجوع عن هذا لاحقاً.</p>
      </Sheet>

      {editing && <StartSheet branch={editing} week={week} busy={busy} error={msg?.tone === "error" ? msg.text : null} onClose={() => setEditing(null)}
        onSave={async (liveFrom) => {
          const ok = await run(`/branches/${editing.id}/launch`, { liveFrom },
            (x) => (x.liveFrom ? `يبدأ فرع ${x.name} ${saturdayLabel(x.liveFrom)}، ووصل الخبر إلى مشرفيه.` : `أُلغي موعد فرع ${x.name}.`));
          if (ok) setEditing(null);
        }} />}
    </div>
  );
}

/** اختيار يوم البداية: أيام السبت وحدها، من قبل اثني عشر أسبوعاً إلى بعد ستة عشر. */
function StartSheet({ branch, week, busy, error, onClose, onSave }: {
  branch: BranchDTO; week: IsoDate; busy: boolean; error: string | null; onClose: () => void; onSave: (liveFrom: IsoDate | null) => void;
}) {
  const options = Array.from({ length: 29 }, (_, i) => addWeeks(week, i - 12));
  if (branch.liveFrom && !options.includes(branch.liveFrom)) options.unshift(branch.liveFrom);
  const [value, setValue] = useState<IsoDate>(branch.liveFrom ?? addWeeks(week, 1));
  return (
    <Sheet open title={`بداية فرع ${branch.name}`} onClose={onClose}
      footer={<>
        <button className="btn btn-primary" disabled={busy || value === branch.liveFrom} onClick={() => onSave(value)}>احفظي البداية</button>
        {branch.liveFrom && <button className="btn btn-quiet" disabled={busy} onClick={() => onSave(null)}>بلا موعد</button>}
      </>}>
      {error && <Notice tone="error">{error}</Notice>}
      <label className="field">
        <span>أول أسبوع يُرفع فيه كشف هذا الفرع</span>
        <select className="input" value={value} onChange={(e) => setValue(e.target.value)}>
          {options.map((w) => <option key={w} value={w}>{saturdayLabel(w)}{w === week ? " (هذا الأسبوع)" : ""}</option>)}
        </select>
      </label>
      <p className="sub">لا يُرفع شيء قبل هذا اليوم. يمكنك تقديمه متى شئت، وتأخيره ما لم يُرفع أسبوع بعده.</p>
    </Sheet>
  );
}
