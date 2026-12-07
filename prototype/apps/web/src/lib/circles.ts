// صفحة «حلقاتي»: ترتيب الكشوف، والفرع الذي تُفتح عليه، والبحث. دوال صرفة لتُختبر وحدها.
import type { CircleDTO } from "@alshifa/domain";
import type { SheetState, Task } from "./tasks";

/** null = كل الفروع */
export type BranchChoice = number | null;

/** البحث يظهر حين تطول القائمة فقط. */
export const SEARCH_FROM = 10;

const ORDER: SheetState[] = ["fix", "reopened", "todo", "queued", "asked", "done"];

/** ما يحتاج عملاً أولاً، وما بدأه المشرف قبل ما لم يبدأه. والباقي بترتيبه. */
export const sortSheets = (items: readonly Task[], entered: (t: Task) => number): Task[] =>
  [...items].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || Number(entered(b) > 0) - Number(entered(a) > 0));

/** تُفتح الصفحة على ما اختاره المشرف آخر مرة، وإلا فعلى فرع العمل التالي. */
export function openingBranch(branchIds: readonly number[], chosen: BranchChoice | undefined, next?: Task): BranchChoice {
  if (chosen === null || (chosen !== undefined && branchIds.includes(chosen))) return chosen;
  return next?.circle.branchId ?? null;
}

/** بحث يتجاهل الهمزات والتشكيل والتاء المربوطة، باسم الحلقة أو معلمها. */
const plain = (s: string) => s.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();
export const matchesCircle = (c: CircleDTO, teacher: string, text: string) => plain(`${c.name} ${teacher}`).includes(plain(text));
