// النجمة الثمانية من شعار المركز: علامة حالة الأسبوع لا زخرفة (ui-design-principles §3.4).
export type StarState = "pending" | "submitted" | "approved";

const LABELS: Record<StarState, string> = {
  pending: "لم ترفع",
  submitted: "رُفع الأسبوع",
  approved: "اعتُمد",
};

export function Star({ state }: { state: StarState }) {
  return (
    <svg className="star" data-state={state} viewBox="0 0 24 24" role="img" aria-label={LABELS[state]}>
      {/* مربعان متداخلان بزاوية 45° = نجمة ثمانية */}
      <path d="M12 2.5l2.8 2.7h3.9v3.9l2.8 2.9-2.8 2.8v3.9h-3.9L12 21.5l-2.8-2.8H5.3v-3.9L2.5 12l2.8-2.9V5.2h3.9z" />
      {state === "approved" && <path d="M8.5 12.2l2.3 2.3 4.7-4.8" style={{ stroke: "var(--brown-900)", fill: "none", strokeWidth: 1.8 }} />}
    </svg>
  );
}

export const starLabel = (s: StarState) => LABELS[s];
