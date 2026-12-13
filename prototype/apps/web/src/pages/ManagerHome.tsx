// رئيسية المديرة: ترحيب، ثم ما ينتظر قرارها، ثم أقسامها، ثم حال المركز في ثلاثة أرقام.
// والتنبيهات («هبط…») في أقسامها، وعلى القسم عددها: لا تستقبلها عند الدخول ولا تضيع.
import { useState } from "react";
import { currentWeekStart, EDIT_FIELD_LABELS, monthLabel, rateOf, spanText, weekLabel, weekTitle, type EditRequestItem, type RateKey } from "@alshifa/domain";
import { api, errorText, type User } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { useModel } from "../lib/useInsights";
import { shortStamp } from "../lib/format";
import { href } from "../lib/router";
import { arCount } from "../lib/insights";
import { managerSections, type Waiting } from "../lib/sections";
import { measures, parseScope, scopeFacts, show, signals, type Model } from "../lib/stats";
import { Tiles } from "../components/Tiles";
import { Empty, Notice, PageHead } from "../components/ui";

export function ManagerHome({ user }: { user: User }) {
  const requests = useFetch<{ items: EditRequestItem[] }>("/edit-requests");
  const months = useFetch<{ months: Waiting[] }>("/monthly/waiting");
  const { model, error, staleAt } = useModel();
  const items = requests.data?.items ?? [];
  const waiting = months.data?.months ?? [];
  const failed = (requests.error && !requests.data) || (months.error && !months.data);
  const { sections, counts } = managerSections(waiting, model ? signals(model) : []);
  return (
    <div className="home wide-home">
      <header className="greet"><p>السلام عليكم</p><h1>{user.displayName}</h1></header>
      <div className="home-main">
        {failed && <Notice tone="error">تعذّر تحميل ما ينتظرك. {requests.error ?? months.error}</Notice>}
        {(requests.staleAt ?? months.staleAt) && <Notice>دون اتصال: قد يكون وصلك طلب جديد لم يظهر هنا.</Notice>}
        {requests.data && months.data && (items.length + waiting.length > 0 ? (
          <section className="week-card" aria-labelledby="waiting">
            <h2 id="waiting" className="week-name">ينتظر قرارك</h2>
            <ul className="decisions">
              {items.length > 0 && (
                <li><a href={href("requests")}>
                  <span><b>{items.length === 1 ? `طلب تعديل كشف ${items[0]!.circleName}` : arCount(items.length, { one: "طلب تعديل", two: "طلبا تعديل", few: "طلبات تعديل", many: "طلب تعديل" })}</b>
                    <small>{items.length === 1 ? `فرع ${items[0]!.branchName}، ${weekLabel(items[0]!.weekStart)}` : "مشرفون ينتظرون ردك"}</small></span>
                  <span aria-hidden>‹</span>
                </a></li>
              )}
              {waiting.map((w) => (
                <li key={w.month}><a href={href(`monthly/${w.month}`)}>
                  <span><b>تقارير {monthLabel(w.month)} جاهزة</b>
                    <small>{arCount(w.count, { one: "تقرير حلقة واحدة", two: "تقريرا حلقتين", few: "تقارير", many: "تقريراً" })} بانتظار اعتمادك</small></span>
                  <span aria-hidden>‹</span>
                </a></li>
              ))}
            </ul>
          </section>
        ) : <Quiet />)}
      </div>
      <Tiles sections={sections} counts={counts} userId={user.id} />
      <div className="home-state">
        {model && staleAt && <Notice>دون اتصال: هذه آخر أرقام محفوظة ({shortStamp(staleAt)}).</Notice>}
        {model ? <State m={model} /> : error ? <Notice tone="error">{error}</Notice> : <p className="sub" role="status">جارٍ حساب الأرقام…</p>}
      </div>
    </div>
  );
}

/** لا قرار ينتظرها: البطاقة تقول ذلك، وتعرض ما رُفع هذا الأسبوع. */
function Quiet() {
  const { data } = useSync();
  if (!data) return null;
  const week = currentWeekStart();
  const active = data.circles.filter((c) => c.status === "active");
  const sent = active.filter((c) => data.submissions.some((s) => s.circleId === c.id && s.weekStart === week)).length;
  return (
    <section className="week-card">
      <p className="week-name">{weekTitle(week)}</p>
      <p className="week-dates">{spanText(week, week, data.settings.study_last_day)}</p>
      <h2>لا شيء ينتظر قرارك</h2>
      {active.length > 0 && (
        <>
          <p>رُفع {sent} من {arCount(active.length, { one: "كشف واحد", two: "كشفين", few: "كشوف", many: "كشفاً" })} هذا الأسبوع</p>
          <div className="week-bar" aria-hidden><span style={{ inlineSize: `${(sent / active.length) * 100}%` }} /></div>
        </>
      )}
    </section>
  );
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
      <PageHead back={href("")} title="طلبات التعديل" sub="كشوف رفعها المشرفون ووجدوا فيها خطأ. السماح يفتح الكشف لرفعة واحدة." />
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

function State({ m }: { m: Model }) {
  const p = m.main;
  const defs = measures(m);
  const all = parseScope(m, "all");
  return (
    <>
      {p && (
        <section>
          <h2 className="home-title">المركز {p.phrase}</h2>
          <div className="three">
            {(["hifz", "review", "attendance"] as RateKey[]).map((k) => {
              const now = rateOf(k, scopeFacts(m, all, p.weeks), m.good);
              const old = p.previous ? rateOf(k, scopeFacts(m, all, p.previous.weeks), m.good) : null;
              const a = show(k, now), b = show(k, old);
              const diff = now !== null && old !== null ? Math.round(now * 100) - Math.round(old * 100) : null;
              return (
                <a key={k} href={href(`stats/${k}/all/${p.key}`)}>
                  <strong className="num">{a}</strong>
                  <span>{defs.find((d) => d.key === k)!.title}</span>
                  {diff !== null && <small data-dir={diff >= 3 ? "up" : diff <= -3 ? "down" : undefined}>{diff === 0 ? `مثل ${p.previous!.label}` : Math.abs(diff) < 3 ? `قريب من ${p.previous!.label}` : <>{diff > 0 ? "ارتفع" : "انخفض"}، كان <span className="num">{b}</span></>}</small>}
                </a>
              );
            })}
          </div>
        </section>
      )}
      {!p && <Notice>تظهر أرقام المركز هنا بعد رفع أول كشف.</Notice>}
    </>
  );
}
