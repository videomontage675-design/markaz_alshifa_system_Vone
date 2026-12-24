// صحة النظام (المراقبة، HLD/07 §13)، لمن يملك ops.view: بطاقة حالة آخر 24 ساعة، ثم ثلاثة أرقام،
// ثم «يحتاج نظرك» (الحسابات المقفلة والأحداث)، ثم سجل التدقيق. بنمط رئيسية المديرة، ولا مكوّن جديد.
// التصميم المختار: docs/03-design/screens/ops-monitoring/options.png (الخيار 1، ويُفتح من سطر الحالة في الرئيسية).
import { useState } from "react";
import type { AuditDTO, OpsEventDTO, OpsSummary } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { useFetch } from "../../lib/useFetch";
import { useSync } from "../../lib/sync";
import { href } from "../../lib/router";
import { shortStamp } from "../../lib/format";
import { auditRow, errorsPhrase, eventRow } from "../../lib/ops";
import { NavIcon } from "../../components/Icon";
import { Notice, PageHead } from "../../components/ui";

/** ما يظهر من «يحتاج نظرك» قبل «الكل». */
const FIRST = 5;
/** حجم صفحة سجل التدقيق في الخادم (monitoring/overview.ts). */
const PAGE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

export function Health() {
  const { data } = useSync();
  const ops = useFetch<{ summary: OpsSummary; events: OpsEventDTO[] }>("/admin/ops");
  const audit = useFetch<{ items: AuditDTO[] }>("/admin/audit");
  const [all, setAll] = useState(false);
  const [older, setOlder] = useState<AuditDTO[]>([]);
  const [end, setEnd] = useState(false);
  const [moreErr, setMoreErr] = useState<string | null>(null);

  if (ops.error && !ops.data) return <div className="admin-page"><PageHead back={href("")} title="صحة النظام" /><Notice tone="error">{ops.error}</Notice></div>;
  if (!ops.data) return <p className="sub" role="status">جارٍ التحميل…</p>;

  const { summary: s, events } = ops.data;
  const circleName = (id: number) => data?.circles.find((c) => c.id === id)?.name;
  const recent = events.filter((e) => Date.now() - new Date(e.at).getTime() < DAY_MS);
  const shown = all ? events : recent.slice(0, FIRST);
  const needs = s.lockedUsernames.length + recent.length;
  const auditItems = [...(audit.data?.items ?? []), ...older];

  const loadOlder = async () => {
    const last = auditItems.at(-1);
    if (!last) return;
    try {
      const r = await api<{ items: AuditDTO[] }>(`/admin/audit?before=${last.id}`);
      setOlder([...older, ...r.items]);
      if (r.items.length < PAGE) setEnd(true);
      setMoreErr(null);
    } catch (e) { setMoreErr(errorText(e)); }
  };

  return (
    <div className="admin-page">
      <PageHead back={href("")} title="صحة النظام" />
      {ops.staleAt && <Notice>دون اتصال: آخر بيانات محفوظة.</Notice>}

      <section className="glance-card" aria-labelledby="health">
        <div className="glance-card-top">
          <span className="week-name">آخر 24 ساعة</span>
          <span className="badge" data-tone={s.errors ? "error" : "ok"}>{s.errors ? "عطل" : "سليم"}</span>
        </div>
        <div className="glance-card-row">
          <span className="decide-icon" data-tone={s.errors ? "error" : "ok"}><NavIcon name={s.errors ? "alert" : "check"} /></span>
          <div>
            <h2 id="health">{s.errors ? `${errorsPhrase(s.errors)} في الخادم` : "لا أعطال في الخادم"}</h2>
            <p>{s.lastErrorAt ? `آخر عطل ${shortStamp(s.lastErrorAt)}` : "لم يُسجَّل عطل"}</p>
          </div>
        </div>
        <div className="glance-foot"><span>إشعارات لم تصل</span><b className="num">{s.pushFailed}</b></div>
      </section>

      <dl className="mr-kpis">
        <div><dd className="num">{s.errors}</dd><dt>أعطال</dt></div>
        <div><dd className="num">{s.rejected}</dd><dt>رفض</dt></div>
        <div><dd className="num">{s.failedLogins}</dd><dt>دخول فاشل</dt></div>
      </dl>

      <section className="decisions-list" aria-labelledby="needs">
        <h2 id="needs" className="home-title">يحتاج نظرك {needs > 0 && <span className="num count-soft">({needs})</span>}</h2>
        {needs === 0 && !all ? <p className="all-clear">✓ لا أعطال ولا رفض</p> : null}
        <ul className="decide-rows">
          {s.lockedUsernames.map((u) => (
            <li key={`l-${u}`}>
              <div className="decide-row">
                <span className="decide-icon" data-tone="warn"><NavIcon name="key" /></span>
                <span className="decide-text"><b dir="ltr">{u}</b><small>مقفل بعد محاولات دخول فاشلة</small></span>
              </div>
            </li>
          ))}
          {shown.map((e) => {
            const r = eventRow(e, circleName);
            return (
              <li key={e.id}>
                <div className="decide-row">
                  <span className="decide-icon" data-tone={r.tone}><NavIcon name={r.icon} /></span>
                  <span className="decide-text"><b>{r.title}</b><small>{r.detail}</small></span>
                  <span className="num count-soft">{shortStamp(e.at)}</span>
                </div>
              </li>
            );
          })}
          {events.length > shown.length && (
            <li><button type="button" className="decide-row row-more" onClick={() => setAll(true)}>الكل ({events.length})</button></li>
          )}
          {all && <li><button type="button" className="decide-row row-more" onClick={() => setAll(false)}>أقل</button></li>}
        </ul>
      </section>

      <section className="decisions-list" aria-labelledby="audit">
        <h2 id="audit" className="home-title">سجل التدقيق</h2>
        {audit.error && !audit.data && <Notice tone="error">{audit.error}</Notice>}
        <ul className="decide-rows">
          {auditItems.map((a) => {
            const r = auditRow(a);
            return (
              <li key={a.id}>
                <div className="decide-row">
                  <span className="decide-icon" data-tone={r.tone}><NavIcon name={r.icon} /></span>
                  <span className="decide-text"><b>{r.title}</b>{r.detail && <small>{r.detail}</small>}</span>
                  <span className="num count-soft">{shortStamp(a.at)}</span>
                </div>
              </li>
            );
          })}
          {!end && auditItems.length > 0 && auditItems.length % PAGE === 0 && (
            <li><button type="button" className="decide-row row-more" onClick={() => void loadOlder()}>الأقدم</button></li>
          )}
        </ul>
        {moreErr && <Notice tone="error">{moreErr}</Notice>}
      </section>
    </div>
  );
}
