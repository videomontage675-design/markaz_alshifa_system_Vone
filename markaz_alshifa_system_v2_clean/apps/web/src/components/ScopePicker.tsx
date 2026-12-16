// ما يُصدَّر عنه تقرير الفترة (الشكل 1): المركز أو فرع أو حلقة، ثم القائمة التي يحتاجها الاختيار فقط.
// المديرة لكل الفروع؛ والمشرف لفرعه وحلقاته (والبيانات أصلاً لا تصله إلا من فروعه).
import type { Workspace } from "@alshifa/domain";
import { useSync } from "../lib/sync";
import { Segmented } from "./ui";

type Kind = "all" | "branch" | "circle";

/** مفتاح النطاق: "all"، أو "b3" للفرع، أو "c12" للحلقة (كما في parseScope). */
export function ScopePicker({ role, value, onChange }: { role: Workspace; value: string; onChange: (key: string) => void }) {
  const { data } = useSync();
  if (!data) return null;
  const branches = data.branches.filter((b) => b.status === "active");
  const circles = data.circles.filter((c) => c.status === "active");
  const kind: Kind = value.startsWith("c") ? "circle" : value.startsWith("b") ? "branch" : "all";
  const id = Number(value.slice(1));
  const branchId = kind === "circle" ? circles.find((c) => c.id === id)?.branchId ?? branches[0]?.id : kind === "branch" ? id : branches[0]?.id;
  const inBranch = circles.filter((c) => c.branchId === branchId);
  const manager = role === "manager";
  const one = branches.length === 1;
  const options: { value: Kind; label: string }[] = [
    ...(manager ? [{ value: "all" as const, label: "المركز" }] : []),
    { value: "branch", label: manager || !one ? "فرع" : "فرعي" },
    { value: "circle", label: "حلقة" },
  ];
  const to = (k: Kind) => onChange(k === "all" ? "all" : k === "branch" ? `b${branchId}` : `c${inBranch[0]?.id ?? circles[0]?.id}`);
  return (
    <div className="scope-choose no-print">
      <div className="field"><span>التقرير عن</span>
        <Segmented label="التقرير عن" value={kind} options={options} onChange={to} /></div>
      {kind !== "all" && !(one && !manager) && (
        <label className="field"><span>الفرع</span>
          <select className="input" value={branchId} onChange={(e) => {
            const b = Number(e.target.value);
            onChange(kind === "branch" ? `b${b}` : `c${circles.find((c) => c.branchId === b)?.id}`);
          }}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      )}
      {kind === "circle" && (
        <label className="field"><span>الحلقة</span>
          <select className="input" value={id} onChange={(e) => onChange(`c${e.target.value}`)}>
            {inBranch.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      )}
    </div>
  );
}
