// «الإعدادات» لمسؤول النظام: قائمة أقسام، وكل قسم صفحة بزر حفظ واحد. والأدوار قسم منها.
import { useEffect, useState } from "react";
import { can, type Bootstrap, type PeriodLimit } from "@alshifa/domain";
import { api, errorText, type User } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { href } from "../../lib/router";
import { NavIcon, type IconName } from "../../components/Icon";
import { Field, Notice, PageHead, Segmented } from "../../components/ui";
import { SaveBar, SwitchRow, useAction } from "./parts";

type SettingsDTO = Bootstrap["settings"];

export const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const MONTH_NAMES = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** حد الفترة: عدد ووحدة، أو بلا حد. */
/** حقل رقم بسيط: يُظهر الأرقام 0-9 دائماً، ويقبل الأرقام العربية (٠-٩) من لوحة المفاتيح، ويُلزم الحدين عند مغادرته. */
function NumField({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const read = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, ""));
  return (
    <input className="input ltr num" type="text" inputMode="numeric" aria-label={label} value={text}
      onChange={(e) => { setText(e.target.value); const n = read(e.target.value); if (n >= min && n <= max) onChange(n); }}
      onBlur={() => { const n = Math.min(max, Math.max(min, read(text) || min)); setText(String(n)); onChange(n); }} />
  );
}

function LimitField({ label, value, onChange }: { label: string; value: PeriodLimit | null; onChange: (v: PeriodLimit | null) => void }) {
  return (
    <div className="form-row">
      <Field label={label}>
        <select className="input" value={value ? value.unit : "none"} onChange={(e) => {
          const u = e.target.value;
          onChange(u === "none" ? null : { unit: u as PeriodLimit["unit"], count: value?.count ?? (u === "week" ? 4 : 3) });
        }}>
          <option value="month">بالأشهر</option>
          <option value="week">بالأسابيع</option>
          <option value="none">بلا حد</option>
        </select></Field>
      {value && <Field label="العدد"><NumField value={value.count} min={1} max={value.unit === "week" ? 104 : 60} onChange={(count) => onChange({ ...value, count })} /></Field>}
    </div>
  );
}

type Section = "week" | "upload" | "attendance" | "accounts" | "grades" | "recitation";
const TITLES: Record<Section, string> = {
  week: "الأسبوع الدراسي والتقارير", upload: "الانقطاع والرفع", attendance: "حدود الحضور",
  accounts: "كلمة المرور وجوال المسؤول", grades: "سلّم التقدير", recitation: "أنواع التسميع",
};
const ltr = (t: string) => `\u2066${t}\u2069`;

export function SettingsHome({ user }: { user: User }) {
  const { data } = useSync();
  if (!data) return null;
  const s = data.settings;
  const row = (path: string, icon: IconName, title: string, sub?: string) => (
    <li key={path}>
      <a className="decide-row" href={href(path)}>
        <span className="decide-icon"><NavIcon name={icon} /></span>
        <span className="decide-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
        <NavIcon name="chev" />
      </a>
    </li>
  );
  return (
    <div className="admin-page">
      <PageHead title="الإعدادات" />
      <section aria-labelledby="set-center">
        <h2 id="set-center" className="home-title">المركز</h2>
        <ul className="decide-rows">
          {row("settings/week", "calendar", TITLES.week, `آخر يوم: ${WEEKDAYS[s.study_last_day]}`)}
          {row("settings/upload", "clock", TITLES.upload, `الموعد: ${WEEKDAYS[s.upload_deadline.weekday]} ${ltr(s.upload_deadline.time)}`)}
          {row("settings/attendance", "chart", TITLES.attendance, `أقل من ${ltr(`${s.low_attendance}%`)}`)}
          {row("settings/grades", "check", TITLES.grades)}
          {row("settings/recitation", "book", TITLES.recitation)}
          {can(user, "access.manage") && row("roles", "shield", "الأدوار والصلاحيات")}
        </ul>
      </section>
      <section aria-labelledby="set-acc">
        <h2 id="set-acc" className="home-title">الحسابات</h2>
        <ul className="decide-rows">
          {row("settings/accounts", "key", "كلمة المرور وجوال المسؤول", `${s.password_change_enabled !== false ? "التغيير الذاتي مسموح" : "التغيير الذاتي ممنوع"} · ${s.admin_phone ? ltr(s.admin_phone) : "بلا جوال"}`)}
          {row("account", "person", "حسابي")}
        </ul>
      </section>
    </div>
  );
}

export function SettingsSection({ section }: { section: string }) {
  const sec = (Object.keys(TITLES) as Section[]).find((k) => k === section);
  if (!sec) return <Notice tone="error">القسم غير موجود. <a href={href("settings")}>الإعدادات</a></Notice>;
  return (
    <div className="admin-page">
      <PageHead back={href("settings")} title={TITLES[sec]} />
      {sec === "grades" ? <GradesForm /> : sec === "recitation" ? <RecitationForm /> : <GeneralForm section={sec} />}
    </div>
  );
}

/** الأقسام التي تُحفظ في الإعدادات العامة: كل قسم يعرض حقوله، والحفظ يرسل الإعدادات كلها. */
function GeneralForm({ section }: { section: Exclude<Section, "grades" | "recitation"> }) {
  const { data, online } = useSync();
  const { run, busy, note } = useAction();
  const [s, setS] = useState<SettingsDTO | undefined>(data?.settings);
  useEffect(() => { if (data && !s) setS(data.settings); }, [data, s]);
  if (!s) return null;
  return (
    <>
      <div aria-live="polite">{note}</div>
      {section === "week" && (
        <>
          <div className="field"><span>آخر يوم دراسي في الأسبوع</span>
            <Segmented label="آخر يوم دراسي" value={String(s.study_last_day)} onChange={(v) => setS({ ...s, study_last_day: Number(v) })}
              options={[0, 1, 2, 3, 4, 5].map((i) => ({ value: String(i), label: WEEKDAYS[i]! }))} /></div>
          <div className="form-row">
            <Field label="بداية العام الدراسي: الشهر">
              <select className="input" value={s.school_year_start?.month ?? ""} onChange={(e) => setS({ ...s, school_year_start: e.target.value ? { month: Number(e.target.value), day: s.school_year_start?.day ?? 1 } : null })}>
                <option value="">لم تُضبط</option>
                {MONTH_NAMES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select></Field>
            <Field label="اليوم">
              <select className="input" value={s.school_year_start?.day ?? 1} disabled={!s.school_year_start}
                onChange={(e) => setS({ ...s, school_year_start: { month: s.school_year_start!.month, day: Number(e.target.value) } })}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
              </select></Field>
          </div>
          <LimitField label="أطول فترة تقرير للمشرف" value={s.report_max.supervisor} onChange={(v) => setS({ ...s, report_max: { ...s.report_max, supervisor: v } })} />
          <LimitField label="أطول فترة تقرير للمديرة" value={s.report_max.manager} onChange={(v) => setS({ ...s, report_max: { ...s.report_max, manager: v } })} />
        </>
      )}
      {section === "upload" && (
        <>
          <div className="form-row">
            <Field label="موعد الرفع: اليوم">
              <select className="input" value={s.upload_deadline.weekday} onChange={(e) => setS({ ...s, upload_deadline: { ...s.upload_deadline, weekday: Number(e.target.value) } })}>
                {WEEKDAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select></Field>
            <Field label="الساعة"><input className="input ltr" type="time" value={s.upload_deadline.time}
              onChange={(e) => setS({ ...s, upload_deadline: { ...s.upload_deadline, time: e.target.value } })} /></Field>
          </div>
          <Field label="مدة الانقطاع (أسابيع غياب كامل دون عذر)">
            <select className="input" value={s.dropout_weeks} onChange={(e) => setS({ ...s, dropout_weeks: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select></Field>
          <div className="field"><span>اتجاه الحفظ للطالب الجديد</span>
            <Segmented label="الاتجاه الافتراضي" value={s.default_direction} onChange={(default_direction) => setS({ ...s, default_direction })}
              options={[{ value: "backward", label: "من الناس" }, { value: "forward", label: "من البقرة" }]} /></div>
        </>
      )}
      {section === "attendance" && (
        <div className="form-row">
          <Field label="الحضور المنخفض: أقل من (%)">
            <NumField value={s.low_attendance} min={1} max={100} onChange={(low_attendance) => setS({ ...s, low_attendance })} /></Field>
          <Field label="هبوط الحضور: بمقدار (نقطة) فأكثر">
            <NumField value={s.drop_alert} min={1} max={100} onChange={(drop_alert) => setS({ ...s, drop_alert })} /></Field>
        </div>
      )}
      {section === "accounts" && (
        <>
          <ul className="switch-list">
            <SwitchRow label="تغيير كلمة المرور ذاتياً" on={s.password_change_enabled !== false} onChange={(on) => setS({ ...s, password_change_enabled: on })} />
          </ul>
          <Field label="جوال مسؤول النظام (واتساب)" hint="مع رمز الدولة، مثل 967770000000. يظهر في «نسيت كلمة المرور؟».">
            <input className="input ltr" inputMode="tel" autoComplete="tel" value={s.admin_phone ?? ""} onChange={(e) => setS({ ...s, admin_phone: e.target.value })} /></Field>
        </>
      )}
      <SaveBar busy={busy} disabled={!online} onSave={() => void run(() => api("/admin/settings", { method: "PUT", body: s }), "حُفظت الإعدادات.")} />
    </>
  );
}

type Item = { code?: string; label: string; isActive: boolean };

/** قائمة تسميات بمفتاح تفعيل لكل منها: سلّم التقدير وأنواع التسميع. */
function LabelList({ items, setItems, name, addLabel }: { items: Item[]; setItems: (x: Item[]) => void; name: string; addLabel: string }) {
  return (
    <>
      <ul className="switch-list">
        {items.map((g, i) => (
          <li key={g.code ?? `new-${i}`}>
            <div className="switch-row">
              <input className="input" value={g.label} aria-label={`${name} ${i + 1}`} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <button type="button" role="switch" className="switch" aria-checked={g.isActive} aria-label={`تفعيل ${g.label || `${name} ${i + 1}`}`}
                onClick={() => setItems(items.map((x, j) => (j === i ? { ...x, isActive: !x.isActive } : x)))} />
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-quiet" onClick={() => setItems([...items, { label: "", isActive: true }])}><NavIcon name="plus" /> {addLabel}</button>
    </>
  );
}

function GradesForm() {
  const { online } = useSync();
  const { run, busy, note } = useAction();
  const [grades, setGrades] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<{ grades: Item[] }>("/admin/grades").then((r) => setGrades(r.grades)).catch((e) => setErr(errorText(e))); }, []);
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!grades) return <p className="sub" role="status">جارٍ التحميل…</p>;
  return (
    <>
      <div aria-live="polite">{note}</div>
      <LabelList items={grades} setItems={setGrades} name="تسمية التقدير" addLabel="درجة" />
      <SaveBar label="حفظ السلّم" busy={busy} disabled={!online || grades.some((g) => !g.label.trim())}
        onSave={() => void run(() => api("/admin/grades", { method: "PUT", body: { grades } }), "حُفظ سلّم التقدير.")} />
    </>
  );
}

function RecitationForm() {
  const { online } = useSync();
  const { run, busy, note } = useAction();
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<{ items: Item[] }>("/admin/daily/recitation-types").then((r) => setItems(r.items)).catch((e) => setErr(errorText(e))); }, []);
  if (err) return <Notice tone="error">{err}</Notice>;
  if (!items) return <p className="sub" role="status">جارٍ التحميل…</p>;
  // النوع الجديد يحتاج رمزاً ثابتاً قبل حفظه
  const withCodes = (x: Item[]) => x.map((t) => (t.code ? t : { ...t, code: `custom_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}` }));
  return (
    <>
      <div aria-live="polite">{note}</div>
      <LabelList items={items} setItems={(x) => setItems(withCodes(x))} name="اسم نوع التسميع" addLabel="نوع" />
      <SaveBar label="حفظ أنواع التسميع" busy={busy} disabled={!online || items.some((t) => !t.label.trim())}
        onSave={() => void run(() => api("/admin/daily/recitation-types", { method: "PUT", body: { items } }), "حُفظت أنواع التسميع.")} />
    </>
  );
}
