// إشعار جديد (قرار صاحب المشروع، 17 ديسمبر 2026): الشكل 1 «ثلاث خطوات» في docs/03-design/screens/announcements/options.png.
// النوع، ثم إلى من، ثم النص. وعدد المستلمين ظاهر قبل الإرسال. الخادم يقيّد المستلمين بنطاق المرسِل.
import { useEffect, useState } from "react";
import {
  ANNOUNCEMENT_KINDS, ANNOUNCEMENT_LABELS, ANNOUNCEMENT_MAX, type AnnouncementKind, type AnnouncementOptions, type AnnouncementTarget,
} from "@alshifa/domain";
import { api, errorText } from "../../lib/api";
import { useFetch } from "../../lib/useFetch";
import { go, href } from "../../lib/router";
import { Notice, Segmented } from "../../components/ui";

type Mode = AnnouncementTarget["type"];
const MODES: { value: Mode; label: string }[] = [
  { value: "all", label: "الجميع" }, { value: "roles", label: "دور" }, { value: "branches", label: "فرع" }, { value: "users", label: "أشخاص" },
];

/** رسالة الإرسال للصفحة التالية («المرسَل»): التطبيق يعيد تركيب الصفحة مع كل رابط */
export let sentFlash: string | null = null;
export const takeSentFlash = () => { const f = sentFlash; sentFlash = null; return f; };

export function Compose() {
  const { data: options, error } = useFetch<AnnouncementOptions>("/announcements/options");
  const [kind, setKind] = useState<AnnouncementKind>("circular");
  const [mode, setMode] = useState<Mode>("all");
  const [picked, setPicked] = useState<Record<Exclude<Mode, "all">, (string | number)[]>>({ roles: [], branches: [], users: [] });
  const [body, setBody] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const target: AnnouncementTarget | null = mode === "all" ? { type: "all" }
    : !picked[mode].length ? null
      : mode === "roles" ? { type: "roles", roles: picked.roles as string[] }
        : mode === "branches" ? { type: "branches", branchIds: picked.branches as number[] }
          : { type: "users", userIds: picked.users as number[] };
  const key = JSON.stringify(target);

  // عدد المستلمين كما يحسبه الخادم، كلما تغيّر الاختيار
  useEffect(() => {
    if (!target) { setCount(0); return; }
    let alive = true;
    setCount(null);
    const t = setTimeout(() => {
      void api<{ count: number }>("/announcements/preview", { body: { target } })
        .then((r) => { if (alive) setCount(r.count); }).catch(() => { if (alive) setCount(0); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [key]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!options) return <p className="sub" role="status">جارٍ التحميل…</p>;

  const toggle = (m: Exclude<Mode, "all">, v: string | number) =>
    setPicked({ ...picked, [m]: picked[m].includes(v) ? picked[m].filter((x) => x !== v) : [...picked[m], v] });
  const choices: Record<Exclude<Mode, "all">, { value: string | number; label: string }[]> = {
    roles: options.roles.map((r) => ({ value: r.code, label: r.label })),
    branches: options.branches.map((b) => ({ value: b.id, label: b.name })),
    users: options.users.map((u) => ({ value: u.id, label: u.name })),
  };

  const send = async () => {
    if (!target) return;
    setBusy(true); setErr(null);
    try {
      await api("/announcements", { body: { kind, body, target } });
      sentFlash = `أُرسل ${ANNOUNCEMENT_LABELS[kind]} إلى ${count} مستلم.`;
      go("notifications/sent");
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <section className="compose">
      <a className="back" href={href("notifications/sent")}>الإشعارات</a>
      <h2 className="role-title">إشعار جديد</h2>
      {err && <Notice tone="error">{err}</Notice>}

      <h3 className="step-head"><span className="step-n">1</span>النوع</h3>
      <ul className="pick-chips" role="radiogroup" aria-label="النوع">
        {ANNOUNCEMENT_KINDS.map((k) => (
          <li key={k}><button type="button" role="radio" aria-checked={kind === k} data-kind={k} onClick={() => setKind(k)}>{ANNOUNCEMENT_LABELS[k]}</button></li>
        ))}
      </ul>

      <h3 className="step-head"><span className="step-n">2</span>إلى</h3>
      <Segmented label="إلى" value={mode} onChange={setMode} options={MODES} />
      {mode !== "all" && (
        <ul className="pick-chips multi" aria-label={MODES.find((m) => m.value === mode)!.label}>
          {choices[mode].map((c) => (
            <li key={c.value}><button type="button" aria-pressed={picked[mode].includes(c.value)} onClick={() => toggle(mode, c.value)}>{c.label}</button></li>
          ))}
        </ul>
      )}
      <p className="recipients" aria-live="polite">{count === null ? "…" : <><span className="num">{count}</span> مستلم</>}</p>

      <h3 className="step-head"><span className="step-n">3</span>النص</h3>
      <textarea className="input compose-text" rows={4} maxLength={ANNOUNCEMENT_MAX} aria-label="النص" value={body} onChange={(e) => setBody(e.target.value)} />

      <button className="btn btn-primary" disabled={busy || !body.trim() || !count} onClick={send}>إرسال</button>
    </section>
  );
}
