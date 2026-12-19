// الإعداد: الإعدادات العامة (موعد الرفع، ومدة الانقطاع، وحدود الفترات).
import { useEffect, useState } from "react";
import type { PeriodLimit } from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { useSync } from "../../lib/sync";
import { Field, Segmented } from "../../components/ui";
import { useAction } from "./parts";
import { WEEKDAYS } from "./Circles";

// ─── الإعدادات وسلّم التقدير ──────────────────────────────────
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

export function Settings() {
  const { data } = useSync();
  const { run, busy, note } = useAction();
  const [s, setS] = useState(data?.settings);
  const [grades, setGrades] = useState<{ code?: string; label: string; isActive: boolean }[] | null>(null);
  const [recitationTypes, setRecitationTypes] = useState<{ code: string; label: string; isActive: boolean }[] | null>(null);
  const [typeError, setTypeError] = useState<string | null>(null);
  useEffect(() => {
    api<{ grades: { code: string; label: string; isActive: boolean }[] }>("/admin/grades")
      .then((r) => setGrades(r.grades)).catch(() => undefined);
    api<{ items: { code: string; label: string; isActive: boolean }[] }>("/admin/daily/recitation-types")
      .then((r) => setRecitationTypes(r.items)).catch((e) => setTypeError(errorText(e)));
  }, []);
  useEffect(() => { if (data && !s) setS(data.settings); }, [data, s]);
  if (!s) return null;
  return (
    <section className="admin-section">
      {note}
      <form className="form" onSubmit={(e) => { e.preventDefault(); void run(() => api("/admin/settings", { method: "PUT", body: s }), "حُفظت الإعدادات."); }}>
        <h3 className="group-title">تغيير كلمة المرور</h3>
        <label className="check"><input type="checkbox" checked={s.password_change_enabled !== false}
          onChange={(e) => setS({ ...s, password_change_enabled: e.target.checked })} /> السماح بتغيير كلمة المرور ذاتياً</label>
        <p className="sub">عند التعطيل، يتجاوز المستخدمون تغيير كلمة المرور الإلزامي ويُمنع تغييرها من صفحة «حسابي». يبقى المسؤول قادراً على تعيين كلمة مرور جديدة من إدارة الحسابات.</p>
        <h3 className="group-title">الانقطاع والرفع</h3>
        <Field label="مدة الانقطاع (أسابيع متتالية من الغياب الكامل دون عذر)">
          <select className="input" value={s.dropout_weeks} onChange={(e) => setS({ ...s, dropout_weeks: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select></Field>
        <div className="form-row">
          <Field label="موعد الرفع الأسبوعي: اليوم">
            <select className="input" value={s.upload_deadline.weekday} onChange={(e) => setS({ ...s, upload_deadline: { ...s.upload_deadline, weekday: Number(e.target.value) } })}>
              {WEEKDAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
            </select></Field>
          <Field label="الساعة"><input className="input ltr" type="time" value={s.upload_deadline.time}
            onChange={(e) => setS({ ...s, upload_deadline: { ...s.upload_deadline, time: e.target.value } })} /></Field>
        </div>
        <div className="field"><span>اتجاه الحفظ الافتراضي للطالب الجديد</span>
          <Segmented label="الاتجاه الافتراضي" value={s.default_direction} onChange={(default_direction) => setS({ ...s, default_direction })}
            options={[{ value: "backward", label: "من الناس" }, { value: "forward", label: "من البقرة" }]} /></div>
        <h3 className="group-title">الأسبوع الدراسي والتقارير</h3>
        <p className="sub">يبدأ الأسبوع السبت دائماً. ويُعرض بتاريخ بدايته وآخر يوم دراسي فيه.</p>
        <Field label="آخر يوم دراسي في الأسبوع">
          <select className="input" value={s.study_last_day} onChange={(e) => setS({ ...s, study_last_day: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5].map((i) => <option key={i} value={i}>{WEEKDAYS[i]}</option>)}
          </select></Field>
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
        <h3 className="group-title">حدود التنبيه على الحضور</h3>
        <p className="sub">متى ينبّه النظام المديرة والمشرفين إلى حضور فرع أو حلقة، في الرئيسية والإحصاء والتقارير الشهرية.</p>
        <div className="form-row">
          <Field label="الحضور المنخفض: أقل من (%)">
            <NumField value={s.low_attendance} min={1} max={100} onChange={(low_attendance) => setS({ ...s, low_attendance })} /></Field>
          <Field label="هبوط الحضور: بمقدار (نقطة) فأكثر">
            <NumField value={s.drop_alert} min={1} max={100} onChange={(drop_alert) => setS({ ...s, drop_alert })} /></Field>
        </div>
        <p className="sub">مثال: حضور <span className="num">{s.low_attendance - 1}%</span> يظهر عليه تنبيه لأنه أقل من <span className="num">{s.low_attendance}%</span>. وإن كان الحضور <span className="num">90%</span> ثم صار <span className="num">{Math.max(0, 90 - s.drop_alert)}%</span> فهذا هبوط <span className="num">{s.drop_alert}</span> نقطة، فيظهر تنبيه.</p>
        <button className="btn btn-primary" disabled={busy}>حفظ الإعدادات</button>
      </form>
      {grades && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); void run(() => api("/admin/grades", { method: "PUT", body: { grades } }), "حُفظ سلّم التقدير."); }}>
          <h3 className="group-title">سلّم التقدير</h3>
          <p className="sub">بالترتيب من الأعلى. الدرجة الموقوفة لا تظهر في الإدخال، وتبقى في الأسابيع القديمة.</p>
          {grades.map((g, i) => (
            <div key={g.code ?? `new-${i}`} className="inline-form">
              <input className="input" value={g.label} aria-label={`تسمية التقدير ${i + 1}`}
                onChange={(e) => setGrades(grades.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <label className="check"><input type="checkbox" checked={g.isActive}
                onChange={(e) => setGrades(grades.map((x, j) => (j === i ? { ...x, isActive: e.target.checked } : x)))} /> مفعّل</label>
            </div>
          ))}
          <div className="actions-row">
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setGrades([...grades, { label: "", isActive: true }])}>إضافة درجة</button>
            <button className="btn btn-primary" disabled={busy || grades.some((g) => !g.label.trim())}>حفظ السلّم</button>
          </div>
        </form>
      )}
      {typeError && <p className="notice error" role="alert">{typeError}</p>}
      {recitationTypes && (
        <form className="form" onSubmit={(e) => {
          e.preventDefault();
          void run(() => api("/admin/daily/recitation-types", {
            method: "PUT", body: { items: recitationTypes },
          }), "حُفظت أنواع التسميع.");
        }}>
          <h3 className="group-title">أنواع التسميع اليومي</h3>
          <p className="sub">تظهر الأنواع المفعّلة للمعلم. النوع الموقوف يبقى في السجلات السابقة.</p>
          {recitationTypes.map((type, i) => (
            <div className="inline-form" key={type.code}>
              <input className="input" value={type.label} aria-label={`اسم نوع التسميع ${i + 1}`}
                onChange={(e) => setRecitationTypes(recitationTypes.map((item, j) =>
                  j === i ? { ...item, label: e.target.value } : item))} />
              <label className="check"><input type="checkbox" checked={type.isActive}
                onChange={(e) => setRecitationTypes(recitationTypes.map((item, j) =>
                  j === i ? { ...item, isActive: e.target.checked } : item))} /> مفعّل</label>
            </div>
          ))}
          <div className="actions-row">
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setRecitationTypes([
              ...recitationTypes,
              { code: `custom_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`, label: "", isActive: true },
            ])}>إضافة نوع</button>
            <button className="btn btn-primary" disabled={busy || recitationTypes.some((type) => !type.label.trim())}>
              حفظ أنواع التسميع
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
