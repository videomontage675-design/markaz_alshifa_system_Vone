// أقسام الصفحة الرئيسية: أيقونة واسم، في مكان ثابت. الرقم لما يحتاج انتباهاً، و«جديد» حتى يُفتح القسم أول مرة.
import { href } from "../lib/router";
import { isFresh, markSeen, type Section } from "../lib/sections";
import { NavIcon } from "./Icon";

export function Tiles({ sections, counts, userId, title = "الأقسام" }: { sections: Section[]; counts: Record<string, number>; userId: number; title?: string }) {
  return (
    <nav className="home-tiles" aria-labelledby="home-sections">
      <h2 id="home-sections" className="home-title">{title}</h2>
      <ul className="tiles">
        {sections.map((s) => (
          <li key={s.key}>
            <a href={href(s.path)} onClick={() => markSeen(s, userId, localStorage)}>
              <span className="tile-icon"><NavIcon name={s.icon} /></span>
              <span>{s.label}{s.total !== undefined && <small className="num"> {s.total}</small>}</span>
              {isFresh(s, userId, localStorage) ? <span className="tile-new">جديد</span>
                : (counts[s.key] ?? 0) > 0 && <span className="tile-count num" aria-label={`${counts[s.key]} تحتاج انتباهك`}>{counts[s.key]}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
