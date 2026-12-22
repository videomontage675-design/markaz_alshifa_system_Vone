// رئيسية المشرف حين ينقطع الاتصال (التصميم المعتمد): ما حُفظ على الجهاز، وما ينتظر الاتصال، وما يعمل دونه.
import { href } from "../lib/router";
import { NavIcon, type IconName } from "../components/Icon";

export const OfflineBanner = () => (
  <section className="sup-card off-banner">
    <span className="decide-icon"><NavIcon name="wifi-off" /></span>
    <span className="decide-text"><b>الإدخال محفوظ على جهازك</b><small>يُرسل وحده عند الاتصال</small></span>
  </section>
);

export function OfflineSections({ queued, entry, roster }: { queued: string[]; entry: string; roster: string | null }) {
  const wait: [IconName, string, string][] = [
    ...(queued.length ? [["upload", "رفع الكشف", `${queued.length === 1 ? "حلقة" : "حلقات"} ${queued.join(" · ")} جاهزة`] as [IconName, string, string]] : []),
    ["table", "ملفات Excel", "التنزيل والرفع"],
  ];
  const works: [string, string, IconName][] = [
    [entry, "الإدخال", "pen"], ...(roster ? [[roster, "دفتر الحلقة", "person"] as [string, string, IconName]] : []), ["sheets", "الكشوف", "report"],
  ];
  return (
    <>
      <section aria-labelledby="off-wait">
        <h2 id="off-wait" className="home-title">يحتاج اتصالاً</h2>
        <ul className="decide-rows">
          {wait.map(([icon, title, sub]) => (
            <li key={title}>
              <div className="decide-row off-row" aria-disabled>
                <span className="decide-icon"><NavIcon name={icon} /></span>
                <span className="decide-text"><b>{title}</b><small>{sub}</small></span>
                <span className="badge">عند الاتصال</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="off-works">
        <h2 id="off-works" className="home-title">يعمل دون اتصال</h2>
        <div className="quick-grid three">
          {works.map(([path, label, icon]) => <a key={label} href={href(path)}><span className="quick-icon"><NavIcon name={icon} /></span>{label}</a>)}
        </div>
      </section>
    </>
  );
}
