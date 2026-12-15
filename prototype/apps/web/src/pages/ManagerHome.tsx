// رئيسية المديرة: نظرة واحدة على الفروع (تصميمها المعتمد).
// سطر القرار، ثم بطاقة الأسبوع الماضي (ما لم يُرفع، وتذكير المشرفين)، ثم مربع لكل فرع مرتب بالحاجة،
// ثم شريط الأقسام. الضغط على فرع يفتح تفاصيله: نافذة من الأسفل على الهاتف، ولوحة جانبية على الحاسوب.
import { useEffect, useState } from "react";
import { addWeeks, currentWeekStart, EDIT_FIELD_LABELS, latestDueWeek, monthLabel, studyEndOf, weekLabel, type DashboardBranch, type EditRequestItem } from "@alshifa/domain";
import { api, errorText, type User } from "../lib/api";
import { useFetch } from "../lib/useFetch";
import { useSync } from "../lib/sync";
import { liveCircles } from "../lib/live";
import { useModel } from "../lib/useInsights";
import { shortStamp } from "../lib/format";
import { href } from "../lib/router";
import { arCount, byNeed, dropOf, isPastDeadline, lowOf } from "../lib/insights";
import { managerSections, type Waiting } from "../lib/sections";
import { signals } from "../lib/signals";
import { Ring } from "../components/Ring";
import { Empty, Notice, PageHead, Sheet } from "../components/ui";
import { useDashboard } from "./Home";

const pctOf = (r: number | null | undefined) => (r === null || r === undefined ? null : Math.round(r * 100));
const dm = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
/** «من 5/12 إلى 9/12/2026» */
function shortSpan(week: string, lastDay: number) {
  const end = studyEndOf(week, lastDay);
  return `من ${dm(week)} إلى ${dm(end)}/${end.slice(0, 4)}`;
}
const sheets = (n: number) => arCount(n, { one: "كشف واحد", two: "كشفان", few: "كشوف", many: "كشفاً" });
const isToday = (at: string | null | undefined) => Boolean(at) && new Date(at!).toDateString() === new Date().toDateString();

function useWide(query = "(min-width: 1024px)") {
  const [wide, setWide] = useState(() => typeof matchMedia === "function" && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return wide;
}

type Tone = "error" | "warn" | undefined;
interface Limits { low: number; drop: number }
interface Glance { b: DashboardBranch; done: number; rate: number | null; was: number | null; drop: number | null; tone: Tone; status: string }

/** حال كل فرع في سطر: ما يحتاج تدخلاً أولاً (لم يرفع شيئاً، هبط حضوره)، ثم ما تأخر بعضه. */
function glance(b: DashboardBranch, prev: DashboardBranch | undefined, late: boolean, lim: Limits): Glance {
  const missing = b.notUploaded.length;
  const done = b.circles - missing;
  const rate = pctOf(b.attendanceRate), was = pctOf(prev?.attendanceRate);
  const drop = rate !== null && was !== null ? was - rate : null;
  let tone: Tone, status: string;
  if (done === 0 && missing > 0) { tone = late ? "error" : "warn"; status = "لم يُرفع شيء"; }
  else if (drop !== null && drop >= Math.round(lim.drop * 100)) { tone = "error"; status = "هبط الحضور"; }
  else if (b.attendanceRate !== null && b.attendanceRate < lim.low) { tone = "error"; status = "الحضور منخفض"; }
  else if (missing > 0) { tone = "warn"; status = `${arCount(missing, { one: "حلقة", two: "حلقتان", few: "حلقات", many: "حلقة" })} ${missing === 1 ? (late ? "متأخرة" : "لم ترفع") : missing === 2 ? (late ? "متأخرتان" : "لم ترفعا") : (late ? "متأخرة" : "لم ترفع")}`; }
  else if (b.flagged > 0) { tone = "warn"; status = arCount(b.flagged, { one: "طالب منقطع", two: "طالبان منقطعان", few: "طلاب منقطعين", many: "طالباً منقطعاً" }); }
  else { tone = undefined; status = "رُفع كله"; }
  return { b, done, rate, was, drop, tone, status };
}
const weight = (t: Tone) => (t === "error" ? 0 : t === "warn" ? 1 : 2);

export function ManagerHome({ user }: { user: User }) {
  const { data } = useSync();
  const settings = data!.settings;
  const requests = useFetch<{ items: EditRequestItem[] }>("/edit-requests");
  const months = useFetch<{ months: Waiting[] }>("/monthly/waiting");
  const { model } = useModel();
  const week = latestDueWeek(settings.upload_deadline);
  const cur = useDashboard(week);
  const prev = useDashboard(addWeeks(week, -1));
  const d = cur.d?.weekStart === week ? cur.d : null;
  const p = prev.d?.weekStart === addWeeks(week, -1) ? prev.d : null;
  const late = isPastDeadline(week, settings.upload_deadline);
  const lim: Limits = { low: lowOf(settings), drop: dropOf(settings) };
  const wide = useWide();
  const [picked, setPicked] = useState<number | null>(null);
  const [reminded, setReminded] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const items = requests.data?.items ?? [];
  const waiting = months.data?.months ?? [];
  const { sections, counts } = managerSections(waiting, model ? signals(model) : []);

  const list = d ? byNeed(d.branches.filter((b) => b.circles > 0), late)
    .map((b) => glance(b, p?.branches.find((x) => x.id === b.id), late, lim))
    .sort((a, b) => weight(a.tone) - weight(b.tone)) : [];
  const total = list.reduce((n, g) => n + g.b.circles, 0);
  const missing = list.reduce((n, g) => n + g.b.notUploaded.length, 0);
  const remindedAt = (b: DashboardBranch) => reminded[b.id] ?? b.remindedAt;
  const toRemind = list.filter((g) => g.b.notUploaded.length && !isToday(remindedAt(g.b))).map((g) => g.b);

  // هذا الأسبوع: من الكشوف المحفوظة على الجهاز
  const now = currentWeekStart();
  const active = liveCircles(data!, now);
  const sentNow = active.filter((c) => data!.submissions.some((s) => s.circleId === c.id && s.weekStart === now)).length;

  const remind = async (branches: DashboardBranch[]) => {
    setBusy(true); setMsg(null);
    let ok = 0;
    try {
      for (const b of branches) {
        const r = await api<{ remindedAt: string }>("/reminders", { body: { branchId: b.id, weekStart: week } });
        setReminded((x) => ({ ...x, [b.id]: r.remindedAt }));
        ok++;
      }
      setMsg({ tone: "ok", text: ok === 1 ? `وصل التذكير إلى مشرف ${branches[0]!.name}.` : `وصل التذكير إلى ${arCount(ok, { one: "مشرف", two: "مشرفَين", few: "مشرفين", many: "مشرفاً" })}.` });
    } catch (e) {
      setMsg({ tone: "error", text: `${ok ? `ذُكّر ${ok}، ثم ` : ""}تعذّر التذكير: ${errorText(e)}` });
    } finally { setBusy(false); }
  };

  const selectedId = picked ?? (wide ? list[0]?.b.id ?? null : null);
  const selected = list.find((g) => g.b.id === selectedId) ?? null;
  const pending = items.length + waiting.reduce((n, w) => n + w.count, 0);
  const decideHref = items.length ? href("requests") : waiting[0] ? href(`monthly/${waiting[0].month}`) : null;

  const detail = selected && (
    <BranchDetail g={selected} late={late} lim={lim} reminded={isToday(remindedAt(selected.b))} busy={busy}
      onRemind={() => remind([selected.b])} />
  );

  return (
    <div className="glance-home">
      <div className="glance-top">
        <p className="glance-hello">السلام عليكم</p>
        {requests.data && months.data && (pending > 0 && decideHref
          ? <a className="decide-pill" data-on href={decideHref}>{items.length
              ? `${arCount(items.length, { one: "طلب تعديل", two: "طلبا تعديل", few: "طلبات تعديل", many: "طلب تعديل" })} ${items.length === 2 ? "ينتظران" : "ينتظر"} قرارك`
              : `تقارير ${monthLabel(waiting[0]!.month)} تنتظر اعتمادك`} ‹</a>
          : <span className="decide-pill">✓ لا شيء ينتظر قرارك</span>)}
      </div>

      <div className="glance-main">
        {cur.stale && <Notice>دون اتصال: هذه آخر أرقام محفوظة ({shortStamp(cur.stale)}).</Notice>}
        {cur.error && !d && <Notice tone="error">{cur.error}</Notice>}
        {!d && !cur.error && <p className="sub" role="status">جارٍ التحميل…</p>}

        {d && (
          <section className="glance-card" aria-labelledby="past-week">
            <div className="glance-card-row">
              <div>
                <p className="week-name" id="past-week">الأسبوع الماضي · <span className="nowrap">{shortSpan(week, settings.study_last_day)}</span></p>
                <h2>{missing ? `${sheets(missing)} ${missing === 1 ? "لم يُرفع" : missing === 2 ? "لم يُرفعا" : "لم تُرفع"}` : "رُفعت كل الكشوف"}</h2>
                <p>{late ? "انتهى الموعد" : "الموعد لم يحن"} · رُفع {total - missing} من {total}</p>
              </div>
              <Ring done={total - missing} of={total} />
            </div>
            {toRemind.length > 0 && (
              <button className="btn btn-gold" disabled={busy} onClick={() => remind(toRemind)}>
                {busy ? "جارٍ التذكير…" : toRemind.length === 1 ? `ذكّري مشرف ${toRemind[0]!.name}` : `ذكّري ${remindWord(toRemind.length)}`}
              </button>
            )}
            {missing > 0 && !toRemind.length && <p className="glance-done">✓ ذُكّر المشرفون اليوم</p>}
            <p className="glance-foot">هذا الأسبوع ({dm(now)}–{dm(studyEndOf(now, settings.study_last_day))}): رُفع {sentNow} من {active.length}، {isPastDeadline(now, settings.upload_deadline) ? "وانتهى الموعد." : "والموعد لم يحن."}</p>
          </section>
        )}
        <div aria-live="polite">{msg && <Notice tone={msg.tone}>{msg.text}</Notice>}</div>

        {list.length > 0 && (
          <section aria-labelledby="branches">
            <div className="glance-head"><h2 id="branches">الفروع في الأسبوع الماضي</h2><span>اضغطي على فرع</span></div>
            <ul className="branch-tiles">
              {list.map((g) => (
                <li key={g.b.id}>
                  <button type="button" data-tone={g.tone} aria-pressed={wide ? g.b.id === selectedId : undefined} onClick={() => setPicked(g.b.id)}>
                    <b className="bt-name">{g.b.name}</b>
                    <span className="bt-row">
                      <Ring done={g.done} of={g.b.circles} />
                      <span className="bt-rate">
                        <strong className="num" dir="ltr">{g.rate === null ? "—" : `${g.rate}%`}</strong>
                        {g.drop !== null && g.drop >= 3 && <small className="num" data-dir="down">{g.drop}↓</small>}
                      </span>
                    </span>
                    <span className="bt-status">{g.status}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="glance-legend">الحلقة حول الرقم: الكشوف المرفوعة من كشوف الفرع. والرقم الكبير: حضور آخر أسبوع.</p>
          </section>
        )}

        <nav className="section-chips" aria-label="الأقسام">
          {sections.filter((s) => s.key !== "students").map((s) => (
            <a key={s.key} href={href(s.path)}>
              {s.key === "stats" && counts.stats ? "تنبيهات الإحصاء" : s.label}
              {counts[s.key] && s.key !== "monthly" ? <b className="num" data-tone={s.key === "uploads" ? "error" : undefined}>{counts[s.key]}</b> : null}
            </a>
          ))}
        </nav>
      </div>

      {wide && <aside className="glance-side" aria-label="تفاصيل الفرع">{detail}</aside>}
      {!wide && (
        <Sheet open={selected !== null} title={selected ? selected.b.name : ""} onClose={() => setPicked(null)} className="branch-sheet">
          {detail}
        </Sheet>
      )}
    </div>
  );
}

function remindWord(n: number) {
  if (n === 2) return "المشرفَين";
  const names = ["", "", "", "الثلاثة", "الأربعة", "الخمسة", "الستة", "السبعة", "الثمانية", "التسعة", "العشرة"];
  return names[n] ? `المشرفين ${names[n]}` : `${n} مشرفاً`;
}

function BranchDetail({ g, late, lim, reminded, busy, onRemind }: { g: Glance; late: boolean; lim: Limits; reminded: boolean; busy: boolean; onRemind: () => void }) {
  const { data } = useSync();
  const { b } = g;
  const missing = b.notUploaded.length;
  const circles = data!.circles.filter((c) => c.branchId === b.id && c.status === "active");
  const lines: string[] = [];
  if (g.done === 0 && missing) lines.push(late ? "لم يُرفع أي كشف وقد انتهى الموعد" : "لم يُرفع أي كشف بعد");
  else {
    if (g.drop !== null && g.drop >= Math.round(lim.drop * 100)) lines.push(`هبط الحضور من ${g.was}% إلى ${g.rate}% في ${arCount(g.done, { one: "الكشف المرفوع", two: "الكشفين المرفوعين", few: "كشوف مرفوعة", many: "كشفاً مرفوعاً" })}`);
    else if (b.attendanceRate !== null && b.attendanceRate < lim.low) lines.push(`الحضور ${g.rate}%، أقل من ${Math.round(lim.low * 100)}%`);
    if (missing) lines.push(`${arCount(missing, { one: "حلقة", two: "حلقتان", few: "حلقات", many: "حلقة" })} ${missing === 1 ? "لم ترفع" : missing === 2 ? "لم ترفعا" : "لم ترفع"}`);
  }
  return (
    <div className="branch-detail">
      <div className="bd-head">
        <h2>{b.name}</h2>
        <p className="sub">مشرف {b.name}</p>
      </div>
      {lines.length > 0 && <p className="bd-alert" data-tone={g.tone}>{lines.join("، و")}.</p>}
      <dl className="bd-stats">
        <div><dt>الكشوف</dt><dd className="num">{g.done}/{b.circles}</dd></div>
        <div><dt>الحضور</dt><dd className="num" dir="ltr">{g.rate === null ? "—" : `${g.rate}%`}</dd>{g.was !== null && g.rate !== null && g.was !== g.rate && <small>كان <span className="num" dir="ltr">{g.was}%</span></small>}</div>
        <div><dt>منبَّه عنهم</dt><dd className="num">{b.flagged}</dd></div>
        <div><dt>الطلاب</dt><dd className="num">{b.students}</dd></div>
      </dl>
      <h3 className="bd-title">الحلقات</h3>
      <ul className="bd-circles">
        {circles.map((c) => {
          const no = b.notUploaded.some((x) => x.circleId === c.id);
          return <li key={c.id} data-up={!no || undefined}><span aria-hidden className="dot" />{c.name}<b>{no ? (late ? "لم يُرفع" : "لم يُرفع بعد") : "رُفع"}</b></li>;
        })}
      </ul>
      <div className="bd-actions">
        {missing > 0 && (reminded
          ? <p className="sub">✓ ذُكّر المشرف اليوم</p>
          : <button className="btn btn-primary" disabled={busy} onClick={onRemind}>ذكّري المشرف</button>)}
        <a className="btn btn-quiet" href={href(`branch/${b.id}`)}>صفحة الفرع ‹</a>
      </div>
    </div>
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
