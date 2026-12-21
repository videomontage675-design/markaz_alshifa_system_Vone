// رئيسية المديرة (التصميم المعتمد في لوحة الإدارة، 21 ديسمبر 2026):
// عبارة اليوم، ثم بطاقة الأسبوع الماضي وزر التذكير، ثم «يحتاج قرارك»، ثم المهام في مكان ثابت.
// والفروع واحداً واحداً في «متابعة الرفع» وصفحة كل فرع.
import { Praise } from "../components/Praise";
import { useState } from "react";
import { addWeeks, can, currentWeekStart, EDIT_FIELD_LABELS, latestDueWeek, monthLabel, studyEndOf, weekLabel, type DashboardBranch, type EditRequestItem } from "@alshifa/domain";
import { api, errorText, type User } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { liveCircles } from "../lib/live";
import { useModel } from "../lib/useInsights";
import { shortStamp } from "../lib/format";
import { href } from "../lib/router";
import { arCount, isPastDeadline } from "../lib/insights";
import { managerSections, type Waiting } from "../lib/sections";
import { signals } from "../lib/signals";
import { Ring } from "../components/Ring";
import { NavIcon, type IconName } from "../components/Icon";
import { Tiles } from "../components/Tiles";
import { Empty, Notice, PageHead } from "../components/ui";
import { useDashboard } from "./Home";

const monthName = (d: string) => monthLabel(d.slice(0, 7)).split(" ")[0];
const dm = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
/** «12–16 ديسمبر»، أو «29 نوفمبر – 3 ديسمبر» */
function daySpan(week: string, lastDay: number) {
  const end = studyEndOf(week, lastDay);
  const a = Number(week.slice(8, 10)), b = Number(end.slice(8, 10));
  return week.slice(0, 7) === end.slice(0, 7) ? `${a}–${b} ${monthName(end)}` : `${a} ${monthName(week)} – ${b} ${monthName(end)}`;
}
const sheets = (n: number) => arCount(n, { one: "كشف واحد", two: "كشفان", few: "كشوف", many: "كشفاً" });
const isToday = (at: string | null | undefined) => Boolean(at) && new Date(at!).toDateString() === new Date().toDateString();

interface Decision { key: string; href: string; icon: IconName; title: string; sub?: string; action?: string; tone?: "error" }

export function ManagerHome({ user }: { user: User }) {
  const { data, online } = useSync();
  const settings = data!.settings;
  const requests = useFetch<{ items: EditRequestItem[] }>("/edit-requests");
  const months = useFetch<{ months: Waiting[] }>("/monthly/waiting");
  const { model } = useModel();
  const week = latestDueWeek(settings.upload_deadline);
  const cur = useDashboard(week);
  const d = cur.d?.weekStart === week ? cur.d : null;
  const late = isPastDeadline(week, settings.upload_deadline);
  const [reminded, setReminded] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const items = requests.data?.items ?? [];
  const waiting = months.data?.months ?? [];
  const list = model ? signals(model) : [];
  const { sections, counts } = managerSections(waiting, list);
  counts.requests = items.length;
  const tasks = sections.filter((s) => s.key !== "announce" || can(user, "announcements.send"));

  const branches = d ? d.branches.filter((b) => b.circles > 0) : [];
  const total = branches.reduce((n, b) => n + b.circles, 0);
  const missing = branches.reduce((n, b) => n + b.notUploaded.length, 0);
  const behind = branches.filter((b) => b.notUploaded.length > 0);
  const remindedAt = (b: DashboardBranch) => reminded[b.id] ?? b.remindedAt;
  const toRemind = behind.filter((b) => !isToday(remindedAt(b)));

  // هذا الأسبوع: من الكشوف المحفوظة على الجهاز
  const now = currentWeekStart();
  const active = liveCircles(data!, now);
  const sentNow = active.filter((c) => data!.submissions.some((s) => s.circleId === c.id && s.weekStart === now)).length;

  const remind = async (targets: DashboardBranch[]) => {
    setBusy(true); setMsg(null);
    let ok = 0;
    try {
      for (const b of targets) {
        const r = await api<{ remindedAt: string }>("/reminders", { body: { branchId: b.id, weekStart: week } });
        setReminded((x) => ({ ...x, [b.id]: r.remindedAt }));
        ok++;
      }
      setMsg({ tone: "ok", text: ok === 1 ? `وصل التذكير إلى مشرف ${targets[0]!.name}.` : `وصل التذكير إلى ${arCount(ok, { one: "مشرف", two: "مشرفَين", few: "مشرفين", many: "مشرفاً" })}.` });
    } catch (e) {
      setMsg({ tone: "error", text: `${ok ? `ذُكّر ${ok}، ثم ` : ""}تعذّر التذكير: ${errorText(e)}` });
    } finally { setBusy(false); }
  };

  // ما ينتظر قرارها: الشهر، وطلبات التعديل، والمنقطعون
  const decisions: Decision[] = [
    ...waiting.map((w): Decision => ({
      key: `m${w.month}`, href: href(`monthly/${w.month}`), icon: "check", title: `تقارير ${monthName(`${w.month}-01`)}`,
      sub: `${arCount(w.count, { one: "تقرير واحد", two: "تقريران", few: "تقارير", many: "تقريراً" })} ${w.count === 1 ? "ينتظر" : w.count === 2 ? "ينتظران" : "تنتظر"}`, action: "اعتمدي",
    })),
    ...items.slice(0, 3).map((r): Decision => ({
      key: `r${r.id}`, href: href("requests"), icon: "pen", title: `طلب تعديل · ${r.circleName}`,
      sub: `فرع ${r.branchName} · أسبوع ${dm(r.weekStart)}`, action: "قرّري",
    })),
    ...list.filter((x) => x.section === "dropouts").map((x): Decision => ({ key: x.id, href: href(x.path), icon: "away", title: x.title, tone: "error" })),
  ];
  const loaded = Boolean(requests.data && months.data);

  return (
    <div className="mgr-home">
      <Praise />
      {cur.stale && <Notice>دون اتصال: آخر أرقام محفوظة ({shortStamp(cur.stale)}).</Notice>}
      {cur.error && !d && <Notice tone="error">{cur.error}</Notice>}
      {!d && !cur.error && <p className="sub" role="status">جارٍ التحميل…</p>}

      {d && (
        <section className="glance-card" aria-labelledby="past-week">
          <div className="glance-card-top">
            <span className="week-name">الأسبوع الماضي · {daySpan(week, settings.study_last_day)}</span>
            {missing > 0 && <span className="badge" data-tone={late ? "error" : "warn"}>{late ? "انتهى الموعد" : "الموعد لم يحن"}</span>}
          </div>
          <div className="glance-card-row">
            <Ring done={total - missing} of={total} />
            <div>
              <h2 id="past-week">{missing ? `${sheets(missing)} ${missing === 1 ? "لم يُرفع" : missing === 2 ? "لم يُرفعا" : "لم تُرفع"}` : "رُفعت كل الكشوف"}</h2>
              <p>{behind.length
                ? arCount(behind.length, late ? { one: "فرع واحد متأخر", two: "فرعان متأخران", few: "فروع متأخرة", many: "فرعاً متأخراً" } : { one: "في فرع واحد", two: "في فرعين", few: "فروع لم تكتمل", many: "فرعاً لم يكتمل" })
                : `${total} من ${total}`}</p>
            </div>
          </div>
          {toRemind.length > 0 && (
            <button className="btn btn-gold" disabled={busy || !online} onClick={() => remind(toRemind)}>
              {!online ? "التذكير يحتاج اتصالاً" : busy ? "جارٍ التذكير…" : toRemind.length === 1 ? `ذكّري مشرف ${toRemind[0]!.name}` : `ذكّري ${remindWord(toRemind.length)}`}
            </button>
          )}
          {missing > 0 && !toRemind.length && <p className="glance-done">✓ ذُكّر المشرفون اليوم</p>}
          <a className="glance-foot" href={href("uploads")}>
            <span>هذا الأسبوع · {daySpan(now, settings.study_last_day)}</span>
            <b className="num">{sentNow} من {active.length}</b>
          </a>
        </section>
      )}
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>

      {loaded && (
        <section className="decisions-list" aria-labelledby="decide">
          <h2 id="decide" className="home-title">يحتاج قرارك {decisions.length > 0 && <span className="num count-soft">({decisions.length})</span>}</h2>
          {decisions.length ? (
            <ul className="decide-rows">
              {decisions.map((x) => (
                <li key={x.key}>
                  <a className="decide-row" href={x.href}>
                    <span className="decide-icon" data-tone={x.tone}><NavIcon name={x.icon} /></span>
                    <span className="decide-text"><b>{x.title}</b>{x.sub && <small>{x.sub}</small>}</span>
                    {x.action ? <span className="badge" data-tone="warn">{x.action}</span> : <NavIcon name="chev" />}
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="all-clear">✓ لا شيء ينتظر قرارك</p>}
        </section>
      )}

      <Tiles sections={tasks} counts={counts} userId={user.id} title="المهام" />
    </div>
  );
}

function remindWord(n: number) {
  if (n === 2) return "المشرفَين";
  const names = ["", "", "", "الثلاثة", "الأربعة", "الخمسة", "الستة", "السبعة", "الثمانية", "التسعة", "العشرة"];
  return names[n] ? `المشرفين ${names[n]}` : `${n} مشرفاً`;
}

// ═══ طلبات تعديل الكشوف (R20) ═════════════════════════════════════

export function EditRequests() {
  const requests = useFetch<{ items: EditRequestItem[] }>("/edit-requests");
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const items = requests.data?.items ?? [];
  const decide = async (r: EditRequestItem, allow: boolean) => {
    setBusy(r.id); setMsg(null);
    try {
      await api(`/edit-requests/${r.id}/decide`, { body: { allow } });
      setMsg({ tone: "ok", text: allow ? `فُتح كشف ${r.circleName} للمشرف ليصحّحه، ويُقفل حين يرفعه.` : `بقي كشف ${r.circleName} كما هو، ووصل الرد إلى المشرف.` });
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
      requests.reload();
    }
  };

  return (
    <div className="narrow">
      <PageHead back={href("")} title="طلبات التعديل" />
      {requests.error && !requests.data && <Notice tone="error">{requests.error}</Notice>}
      {requests.staleAt && <Notice>دون اتصال: قد يكون وصلك طلب جديد لم يظهر هنا.</Notice>}
      <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>
      {items.map((r) => (
        <article key={r.id} className="request-card">
          <div>
            <h2>طلب تعديل كشف {r.circleName}</h2>
            <p className="sub">فرع {r.branchName}، {weekLabel(r.weekStart)}. من {r.requestedBy}، {shortStamp(r.requestedAt)}.</p>
          </div>
          <p>الخطأ في: <b>{r.fields.map((x) => EDIT_FIELD_LABELS[x]).join("، ")}</b>. <a href={href(`report/week/${r.circleId}/${r.weekStart}`)}>عرض الكشف</a></p>
          <div className="request-actions">
            <button className="btn btn-primary" disabled={busy !== null} onClick={() => decide(r, true)}>اسمحي بالتعديل</button>
            <button className="btn btn-quiet" disabled={busy !== null} onClick={() => decide(r, false)}>لا، يبقى كما هو</button>
          </div>
        </article>
      ))}
      {requests.data && !items.length && <Empty>لا طلبات تنتظرك.</Empty>}
    </div>
  );
}
