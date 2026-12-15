// الإعداد (ق-01، ق-02، م غ-10): لمسؤول النظام. كل شيء بيانات تُضبط من هنا دون أي تعديل تقني.
// لكل تبويب ملفه في هذا المجلد.
import { useSync } from "../../lib/sync";
import { href } from "../../lib/router";
import { Notice, PageHead } from "../../components/ui";
import { Branches } from "./Branches";
import { Teachers } from "./Teachers";
import { Circles } from "./Circles";
import { Users } from "./Users";
import { Settings } from "./Settings";
import { Roster } from "./Roster";

const TABS = [
  ["branches", "الفروع"], ["circles", "الحلقات"], ["teachers", "المعلمون"],
  ["users", "الحسابات"], ["settings", "الإعدادات"], ["roster", "الكشوف الأولى"],
] as const;

type Tab = (typeof TABS)[number][0];

/** arg: موضع بعينه داخل التبويب: new، أو رقم حلقة، أو branch-رقم الفرع الذي يحتاج مشرفاً. */
export function Admin({ tab, arg }: { tab?: string; arg?: string }) {
  const current = (TABS.find(([k]) => k === tab)?.[0] ?? "branches") as Tab;
  const { online } = useSync();
  return (
    <>
      <PageHead title="الإعداد" />
      <nav className="tabs" aria-label="أقسام الإعداد">
        {TABS.map(([k, label]) => <a key={k} href={href(`admin/${k}`)} aria-current={k === current ? "page" : undefined}>{label}</a>)}
      </nav>
      {!online && <Notice>لا يوجد اتصال. تعرض الصفحة آخر بيانات محفوظة، والتعديل متاح عند عودة الاتصال.</Notice>}
      {current === "branches" && <Branches />}
      {current === "circles" && <Circles arg={arg} />}
      {current === "teachers" && <Teachers />}
      {current === "users" && <Users arg={arg} />}
      {current === "settings" && <Settings />}
      {current === "roster" && <Roster arg={arg} />}
    </>
  );
}
