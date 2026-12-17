// التقرير على الورق (طباعة أو PDF): وثيقة رسمية مستقلة عن شاشة التطبيق، بشكل ملفات Excel نفسه (apps/api/src/modules/excel-style.ts).
// توضع خارج #root وتبقى مخفية، وعند الطباعة تظهر وحدها. فتعمل أيضاً من قائمة المتصفح.
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { columnGroups, columnLooks, SERIAL, type ReportDoc, type ReportSection } from "@alshifa/domain";

/** أعمدة أكثر من هذا تحتاج الورقة بالعرض */
const PORTRAIT_COLUMNS = 7;

export function Paper({ doc }: { doc: ReportDoc }) {
  const fileName = `${doc.title} ${doc.sub}`.trim();
  useEffect(() => {
    document.body.classList.add("has-paper");
    return () => document.body.classList.remove("has-paper");
  }, []);
  // اسم ملف PDF الذي يقترحه المتصفح هو عنوان الصفحة
  useEffect(() => {
    const normal = document.title;
    const before = () => { document.title = fileName; };
    const after = () => { document.title = normal; };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { after(); window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, [fileName]);

  const wide = [doc, ...(doc.more ?? [])].some((s) => s.columns.length > PORTRAIT_COLUMNS);
  const today = new Date().toLocaleDateString("ar", { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" });
  return createPortal(
    <article className="paper">
      <style>{`@page { size: A4 ${wide ? "landscape" : "portrait"}; margin: 10mm 10mm 14mm; @bottom-center { content: "صفحة " counter(page) " من " counter(pages); font: 9px Cairo, sans-serif; color: #6B5A4A; } }`}</style>
      <header className="paper-head">
        <img src={`${import.meta.env.BASE_URL}logo-512.png`} alt="" />
        <p className="paper-center">مركز الشفاء لتعليم القرآن الكريم وعلومه</p>
        <h1>{doc.title}</h1>
        {doc.sub && <p>{doc.sub}</p>}
      </header>
      {doc.info && <dl className="paper-info">{doc.info.map(([k, v]) => <div key={k}><dt>{k}:</dt><dd>{v}</dd></div>)}</dl>}
      {doc.note && <p className="paper-note">{doc.note}</p>}
      <PaperTable s={doc} summary={doc.summary} />
      {doc.more?.map((s, i) => <PaperTable key={i} s={s} />)}
      {doc.signatures && <div className="paper-sign">{doc.signatures.map((who) => <span key={who}>{who}: ....................</span>)}</div>}
      <p className="paper-date">طُبع في {today}</p>
    </article>,
    document.body,
  );
}

function PaperTable({ s, summary }: { s: ReportSection; summary?: string }) {
  if (!s.columns.length) return null;
  const groups = columnGroups(s.columns);
  const deep = groups.some((g) => g.group);
  const looks = columnLooks(s);
  return (
    <section className="paper-section">
      {s.heading && <h2>{s.heading}</h2>}
      <table>
        <thead>
          <tr>{groups.map((g, i) => (g.group ? <th key={i} colSpan={g.titles.length}>{g.group}</th> : <th key={i} rowSpan={deep ? 2 : 1}>{g.titles[0]}</th>))}</tr>
          {deep && <tr>{groups.flatMap((g, i) => (g.group ? g.titles.map((t) => <th key={`${i}${t}`} className="paper-subhead">{t}</th>) : []))}</tr>}
        </thead>
        <tbody>{s.rows.map((r, i) => (
          <tr key={i}>{r.map((v, k) => <td key={k} data-text={looks[k]!.text || undefined} data-bold={looks[k]!.bold || undefined} data-serial={s.columns[k] === SERIAL || undefined}>{v}</td>)}</tr>
        ))}</tbody>
      </table>
      {summary && <p className="paper-summary">{summary}</p>}
    </section>
  );
}
