// متابعة المديرة الأسبوعية والشهرية: من لم يرفع كشفه، واعتماد تقارير الشهر.
import { useState } from "react";
import {
  currentMonth, currentWeekStart, deadlineOf, isMonthOver, MONTHLY_STATUS_LABELS, monthlyConcerns, monthLabel, numbered, previousMonth, SIGN_MANAGER, weekLabel,
  type BulkApproval, type MonthlyListItem,
} from "@alshifa/domain";
import { api, errorText } from "../lib/api";
import { useSync } from "../lib/sync";
import { useFetch } from "../lib/useFetch";
import { href, replace } from "../lib/router";
import { dayMonth, pct, shortStamp } from "../lib/format";
import { arCount, dropOf, isPastDeadline } from "../lib/insights";
import { MonthPicker } from "../components/PeriodPicker";
import { Share } from "../components/Share";
import { Notice, PageHead } from "../components/ui";
import { NavIcon } from "../components/Icon";
import { useDashboard, WeekPicker } from "./Home";

const sheetsLeft = (n: number) => arCount(n, { one: "كشف واحد", two: "كشفان", few: "كشوف", many: "كشفاً" });

// ═══ كشوف الأسبوع: من لم يرفع؟ ═════════════════════════════════════

export function Uploads({ week: w }: { week?: string }) {
  const { data, online } = useSync();
  const cw = currentWeekStart();
  const week = w ?? cw;
  const { d: dash, error, stale } = useDashboard(week);
  const [busy, setBusy] = useState<number | null>(null);
  const [done, setDone] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<{ id: number; text: string } | null>(null);
  const deadline = data!.settings.upload_deadline;
  const d = dash?.weekStart === week ? dash : null;
  const left = (d?.branches ?? []).filter((b) => b.notUploaded.length).sort((a, b) => b.notUploaded.length - a.notUploaded.length);
  const n = left.reduce((a, b) => a + b.notUploaded.length, 0);
  const remind = async (branchId: number) => {
    setBusy(branchId); setFailed(null);
    try {
      const r = await api<{ remindedAt: string }>("/reminders", { body: { branchId, weekStart: week } });
      setDone((x) => ({ ...x, [branchId]: r.remindedAt }));
    } catch (e) { setFailed({ id: branchId, text: errorText(e) }); } finally { setBusy(null); }
  };
  const shown = (d?.branches ?? []).filter((b) => b.circles > 0);
  const total = shown.reduce((a, b) => a + b.circles, 0);
  const full = shown.filter((b) => !b.notUploaded.length);
  const late = isPastDeadline(week, deadline);
  const isToday = (at: string | null | undefined) => Boolean(at) && new Date(at!).toDateString() === new Date().toDateString();
  const waiting = left.filter((b) => !isToday(done[b.id] ?? b.remindedAt));
  const remindAll = async () => { for (const b of waiting) await remind(b.id); };
  return (
    <div className="narrow">
      <PageHead back={href("")} stepBack title="متابعة الرفع" />
      <WeekPicker value={week} onChange={(x) => replace(`uploads/${x}`)} />
      {stale && <Notice>دون اتصال: آخر بيانات محفوظة ({shortStamp(stale)}).</Notice>}
      {!d && (error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ التحميل…</p>)}
      {d && (
        <section className="up-summary" aria-label="ما رُفع">
          <div className="up-summary-top">
            <b className="num">{total - n} <small>من {total} {total > 10 ? "كشفاً" : "كشوف"}</small></b>
            <span className="badge" data-tone={!n ? "ok" : late ? "error" : "warn"}>{late ? "انتهى الموعد" : "الموعد"} {dayMonth(deadlineOf(week, deadline))}</span>
          </div>
          <span className="up-meter" aria-hidden><span style={{ inlineSize: `${total ? ((total - n) / total) * 100 : 0}%` }} /></span>
          <span className="sub">{n ? `ناقص ${sheetsLeft(n)}` : "رُفعت كلها"}</span>
        </section>
      )}
      {left.length > 0 && (
        <section aria-labelledby="up-left">
          <h2 id="up-left" className="group-title">{late ? "متأخرة" : "لم تكتمل"} <span className="num count-soft">({left.length})</span></h2>
          <ul className="decide-rows">
            {left.map((b) => {
              const at = done[b.id] ?? b.remindedAt;
              return (
                <li key={b.id} className="decide-row">
                  <span className="decide-icon"><NavIcon name="building" /></span>
                  <a className="decide-text" href={href(`branch/${b.id}`)}>
                    <b>{b.name}</b>
                    <small>{b.circles - b.notUploaded.length} من {b.circles} · ناقص {b.notUploaded.length}{at && !isToday(at) ? ` · ذُكّر ${shortStamp(at)}` : ""}</small>
                  </a>
                  {isToday(at) ? <span className="badge" data-tone="ok" role="status">✓ ذُكّر اليوم</span>
                    : <button className="btn btn-quiet btn-sm" aria-label={`ذكّري مشرف ${b.name}`} disabled={busy !== null || !online} onClick={() => remind(b.id)}>{busy === b.id ? "…" : "ذكّري"}</button>}
                  {failed?.id === b.id && <p className="field-error" role="alert">{failed.text}</p>}
                </li>
              );
            })}
          </ul>
          {waiting.length > 1 && (
            <button className="btn btn-primary up-all" disabled={busy !== null || !online} onClick={remindAll}>
              {online ? <>ذكّري الباقين <span className="num">({waiting.length})</span></> : "التذكير يحتاج اتصالاً"}
            </button>
          )}
        </section>
      )}
      {full.length > 0 && (
        <section aria-labelledby="up-full">
          <h2 id="up-full" className="group-title">رفعت كاملة <span className="num count-soft">({full.length})</span></h2>
          <ul className="up-full">
            {full.map((b) => <li key={b.id}><a className="badge" data-tone="ok" href={href(`branch/${b.id}`)}>✓ {b.name}</a></li>)}
          </ul>
        </section>
      )}
      {d && shown.length > 0 && (
        <Share doc={{
          title: "متابعة رفع الكشوف", sub: weekLabel(week),
          info: [["الحلقات", total], ["رُفع", total - n], ["بقي", n]],
          ...numbered({
            columns: ["الفرع", "الحلقات", "رُفع", "بقي", "الحلقات التي لم ترفع"],
            rows: shown.map((b) => [b.name, b.circles, b.circles - b.notUploaded.length, b.notUploaded.length, b.notUploaded.map((c) => c.name).join("، ") || "—"]),
          }),
          signatures: SIGN_MANAGER,
        }} />
      )}
    </div>
  );
}

// ═══ تقارير الشهر: السليم دفعة واحدة، وما يحتاج نظراً واحداً واحداً ═══

const CHUNK = 10;

const reasons = (i: MonthlyListItem, drop: number) => monthlyConcerns(i, drop).map((c) =>
  c === "missing" ? `لم يُرفع ${arCount(i.missingWeeks, { one: "أسبوع واحد", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً" })}`
    : c === "edit_open" ? "فيه كشف ينتظر التعديل" : `هبط الحضور من \u2066${pct(i.previousRate)}\u2069 إلى \u2066${pct(i.attendanceRate)}\u2069`).join("، ");

export function ManagerMonthly({ month: m }: { month?: string }) {
  const last = previousMonth(currentMonth());
  const month = m ?? last;
  const { data, error, staleAt, reload } = useFetch<{ items: MonthlyListItem[] }>(`/monthly?month=${month}`);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const items = data?.items ?? [];
  const over = isMonthOver(month);
  const turn = items.filter((i) => i.status === "draft" && over && i.missingWeeks < i.weeks);
  const { data: synced, online } = useSync();
  const drop = dropOf(synced!.settings);
  const sound = turn.filter((i) => !monthlyConcerns(i, drop).length);
  const look = turn.filter((i) => monthlyConcerns(i, drop).length);
  const rest = items.filter((i) => !turn.includes(i));

  const approveAll = async () => {
    const ids = sound.map((i) => i.circleId);
    let done = 0, skipped = 0;
    setMsg(null); setProgress({ done, of: ids.length });
    try {
      for (let i = 0; i < ids.length; i += CHUNK) {
        const r = await api<BulkApproval>("/monthly/approve-sound", { body: { month, circleIds: ids.slice(i, i + CHUNK) } });
        done += r.approved.length; skipped += r.skipped.length;
        setProgress({ done, of: ids.length });
      }
      setMsg(skipped ? { tone: "warn", text: `اعتُمد ${done} من ${ids.length}. والباقي تغيّر منذ فتحتِ الصفحة، فراجعيه قبل اعتماده.` }
        : { tone: "ok", text: `اعتُمدت التقارير السليمة كلها (${done})، ووصل الخبر إلى المشرفين.` });
    } catch (e) {
      setMsg({ tone: "error", text: `${done ? `اعتُمد ${done} من ${ids.length} ثم توقف. ` : ""}${errorText(e)}` });
    } finally {
      setProgress(null);
      reload();
    }
  };
  const row = (i: MonthlyListItem, small: string, end: string, tone?: string) => (
    <li key={i.circleId}><a href={href(`month/${i.circleId}/${month}`)}><b>{i.circleName}، {i.branchName}<small>{small}</small></b><span data-tone={tone}>{end}</span></a></li>
  );
  const approved = items.filter((i) => i.status === "approved").length;
  return (
    <div className="narrow">
      <PageHead back={href("")} stepBack title="اعتماد الشهر" />
      <MonthPicker value={month} disabled={!!progress} onChange={(x) => { setMsg(null); replace(`monthly/${x}`); }} />
      {staleAt && <Notice>دون اتصال: آخر نسخة محفوظة ({shortStamp(staleAt)}).</Notice>}
      {!data && (error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ التحميل…</p>)}
      {data && (
        <section className="glance-card" aria-labelledby="month-sum">
          <div className="glance-card-top">
            <span className="week-name" id="month-sum">{monthLabel(month)} · {arCount(items.length, { one: "تقرير واحد", two: "تقريران", few: "تقارير", many: "تقريراً" })}</span>
            <span className="badge" data-tone={!over ? undefined : turn.length ? "warn" : "ok"}>{!over ? "لم ينتهِ الشهر" : turn.length ? "تنتظر اعتمادك" : "لا شيء ينتظر"}</span>
          </div>
          <dl className="month-stats">
            <div><dd className="num">{sound.length}</dd><dt>سليمة</dt></div>
            <div data-tone={look.length ? "warn" : undefined}><dd className="num">{look.length}</dd><dt>تحتاج نظرك</dt></div>
            <div><dd className="num">{approved}</dd><dt>معتمدة</dt></div>
          </dl>
          {over && sound.length > 0 && (
            <button className="btn btn-gold" disabled={!!progress || !!staleAt || !online} onClick={approveAll}>
              {progress ? `جارٍ الاعتماد: ${progress.done} من ${progress.of}` : !online ? "الاعتماد يحتاج اتصالاً" : <>اعتمدي السليمة <span className="num">({sound.length})</span></>}
            </button>
          )}
        </section>
      )}
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>
      {data && over && look.length > 0 && (
        <section aria-labelledby="month-look">
          <h2 id="month-look" className="group-title">تحتاج نظرك <span className="num count-soft">({look.length})</span></h2>
          <ul className="decide-rows">
            {look.map((i) => {
              const c = monthlyConcerns(i, drop);
              return (
                <li key={i.circleId}>
                  <a className="decide-row" href={href(`month/${i.circleId}/${month}`)}>
                    <span className="decide-icon" data-tone={c.includes("edit_open") && c.length === 1 ? "warn" : "error"}><NavIcon name={c.includes("missing") ? "clock" : c.includes("edit_open") ? "pen" : "chart"} /></span>
                    <span className="decide-text"><b>{i.circleName} · {i.branchName}</b><small>{reasons(i, drop)}</small></span>
                    <NavIcon name="chev" />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {data && over && sound.length > 0 && (
        <details className="more">
          <summary>السليمة ({sound.length})</summary>
          <ul className="plain-list">{sound.map((i) => row(i, `الحضور ${pct(i.attendanceRate)}`, "‹"))}</ul>
        </details>
      )}
      {rest.length > 0 && (
        <details className="more" open={!turn.length}>
          <summary>{turn.length ? "بقية الحلقات" : "كل الحلقات"} ({rest.length})</summary>
          <ul className="plain-list">{rest.map((i) => row(i, i.missingWeeks ? `لم يُرفع ${i.missingWeeks} من ${i.weeks}` : `الحضور ${pct(i.attendanceRate)}`,
            i.status === "draft" ? (over ? "لم ترفع شيئاً" : "لم ينتهِ الشهر") : MONTHLY_STATUS_LABELS[i.status], i.status === "approved" ? "ok" : i.status === "returned" ? "error" : undefined))}</ul>
        </details>
      )}
    </div>
  );
}

