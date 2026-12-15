// «هل هذا صحيح؟»: مراجعة الأسبوع كله قبل رفعه.
import { useState } from "react";
import { exceptionsSummary } from "@alshifa/domain";
import { asEntry } from "../../lib/entry";
import { WeekSummary } from "../../components/WeekSummary";
import type { Row } from "../WeekEntry";

// ═══ «هل هذا صحيح؟» ══════════════════════════════════════════════

export function Review({ rows, female, meetingDays, gradeCodes, onSend }: {
  rows: Row[]; female: boolean; meetingDays: number; gradeCodes: string[]; onSend: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const stalled = new Set(exceptionsSummary(
    rows.map((r) => ({ studentId: r.s.id, name: r.name, direction: r.s.direction, entry: asEntry(r.entry), history: r.history })), { meetingDays, gradeCodes }).stalled);
  return (
    <>
      <h1>هل هذا صحيح؟</h1>
      <WeekSummary female={female} rows={rows.map((r) => ({
        id: r.s.id, name: r.name, direction: r.s.direction, entry: asEntry(r.entry), before: r.before, fullyAbsent: r.fullyAbsent, stalled: stalled.has(r.s.id),
      }))} />
      <div className="actionbar">
        <p className="actionbar-note">بعد الرفع لا يمكنك التعديل.</p>
        <button className="btn btn-primary btn-big" disabled={busy} onClick={() => { setBusy(true); void onSend().finally(() => setBusy(false)); }}>نعم، ارفع الكشف</button>
      </div>
    </>
  );
}
