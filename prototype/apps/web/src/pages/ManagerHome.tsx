// رئيسية المديرة: ما ينتظر قرارها أولاً، ثم حال المركز في ثلاثة أرقام، ثم ما يحتاج متابعة.
import { useState } from "react";
import { EDIT_FIELD_LABELS, monthLabel, rateOf, weekLabel, type EditRequestItem, type RateKey } from "@alshifa/domain";
import { api, errorText } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { shortStamp } from "../lib/format";
import { href } from "../lib/router";
import { arCount } from "../lib/insights";
import { measures, parseScope, scopeFacts, show, signals, type Model } from "../lib/stats";
import { ModelGate } from "../components/ModelGate";
import { Notice, PageHead } from "../components/ui";

export function ManagerHome() {
  const requests = useFetch<{ items: EditRequestItem[] }>("/edit-requests");
  const months = useFetch<{ months: { month: string; count: number }[] }>("/monthly/waiting");
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const items = requests.data?.items ?? [];
  const waiting = months.data?.months ?? [];
  const n = items.length + waiting.length;
  const failed = (requests.error && !requests.data) || (months.error && !months.data);
  const ready = requests.data && months.data;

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
    <>
      <PageHead title={n ? `ينتظرك ${arCount(n, { one: "أمر واحد", two: "أمران", few: "أمور", many: "أمراً" })}` : ready ? "لا شيء ينتظرك" : "الرئيسية"} />
      <div className="halves">
        <div className="half">
          {failed && <Notice tone="error">تعذّر تحميل ما ينتظرك. {requests.error ?? months.error}</Notice>}
          {(requests.staleAt ?? months.staleAt) && <Notice>دون اتصال: قد يكون وصلك طلب جديد لم يظهر هنا.</Notice>}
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
          {waiting.map((w) => (
            <article key={w.month} className="request-card">
              <div>
                <h2>تقارير {monthLabel(w.month)} جاهزة</h2>
                <p className="sub">{arCount(w.count, { one: "تقرير حلقة واحدة", two: "تقريرا حلقتين", few: "تقارير", many: "تقريراً" })} بانتظار اعتمادك. استُخرجت تلقائياً من الكشوف.</p>
              </div>
              <a className="btn btn-primary btn-big" href={href(`monthly/${w.month}`)}>راجعي واعتمدي</a>
            </article>
          ))}
        </div>
        <ModelGate>{(m) => <State m={m} />}</ModelGate>
      </div>
    </>
  );
}

function State({ m }: { m: Model }) {
  const p = m.main;
  const defs = measures(m);
  const all = parseScope(m, "all");
  const list = signals(m);
  return (
    <div className="half">
      {p && (
        <section className="group">
          <h2 className="group-title">حال المركز {p.phrase}</h2>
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
                  {diff !== null && <small data-dir={diff >= 3 ? "up" : diff <= -3 ? "down" : undefined}>{diff === 0 ? `مثل ${p.previous!.label}` : <>{diff > 0 ? "ارتفع" : "انخفض"}، كان <span className="num">{b}</span></>}</small>}
                </a>
              );
            })}
          </div>
        </section>
      )}
      {!p && <Notice>تظهر أرقام المركز هنا بعد رفع أول كشف.</Notice>}
      <section className="group">
        <h2 className="group-title">يحتاج متابعة</h2>
        {list.length ? (
          <ul className="plain-list">{list.map((s) => <li key={s.id}><a href={href(s.path)}><b>{s.title}<small>{s.detail}</small></b><span aria-hidden>‹</span></a></li>)}</ul>
        ) : <p className="sub">لا شيء يحتاج متابعة الآن.</p>}
      </section>
    </div>
  );
}
