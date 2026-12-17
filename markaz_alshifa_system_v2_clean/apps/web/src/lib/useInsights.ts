// بيانات الإحصاء على الجهاز: تُحمَّل مرة، وتبقى في الذاكرة دقائق فلا تُنزَّل مع كل صفحة، ومحفوظة للعمل دون اتصال.
import { useEffect, useMemo, useState } from "react";
import { unpackFacts, type Fact, type InsightsDTO } from "@alshifa/domain";
import { api, errorText, Offline } from "./api";
import { loadCached, saveCached } from "./store";
import { buildModel, type Model } from "./stats";
import { useSync } from "./sync";

const KEY = "insights";
const FRESH_MS = 5 * 60_000;
let mem: { facts: Fact[]; at: number; staleAt: string | null } | null = null;
/** عند الخروج: لا تبقى بيانات حساب لحساب بعده. */
export const resetInsights = () => { mem = null; ranges.clear(); };
let expired = false;
/** طلب المستخدم التحديث بنفسه: لا ننتظر الدقائق الخمس. */
export const expireInsights = () => { expired = true; };

export function useModel(): { model: Model | null; error: string | null; staleAt: string | null } {
  const { data, pulse } = useSync();
  const [state, setState] = useState(mem);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!expired && mem && !mem.staleAt && Date.now() - mem.at < FRESH_MS) return;
    let alive = true;
    const put = (next: NonNullable<typeof mem>) => { if (alive) { mem = next; setState(next); } };
    void (async () => {
      const cached = mem ? undefined : await loadCached<InsightsDTO>(KEY).catch(() => undefined);
      if (cached) put({ facts: unpackFacts(cached.value), at: 0, staleAt: null });
      try {
        const fresh = await api<InsightsDTO>("/insights");
        expired = false;
        put({ facts: unpackFacts(fresh), at: Date.now(), staleAt: null });
        if (alive) setError(null);
        if (alive) await saveCached(KEY, fresh).catch(() => undefined);
      } catch (e) {
        if (!alive) return;
        if (mem && e instanceof Offline) put({ ...mem, at: 0, staleAt: cached?.at ?? mem.staleAt ?? new Date(mem.at || Date.now()).toISOString() });
        else setError(errorText(e));
      }
    })();
    return () => { alive = false; };
  }, [pulse]);
  const model = useMemo(() => (state && data ? buildModel(data, state.facts) : null), [state, data]);
  return { model, error, staleAt: state?.staleAt ?? null };
}

// ═══ فترة يختارها المستخدم (R25) ═══════════════════════════════════
// الخادم يعيد أسابيع الفترة والفترة السابقة لها بطولها، ويرفض ما تجاوز حد الدور.
const ranges = new Map<string, Fact[]>();

export function useRangeModel(weeks: readonly string[]): { model: Model | null; error: string | null } {
  const { data } = useSync();
  const key = weeks.length ? `${weeks[0]}_${weeks.at(-1)}` : "";
  const [facts, setFacts] = useState<{ key: string; facts: Fact[] } | null>(() => (ranges.has(key) ? { key, facts: ranges.get(key)! } : null));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    if (ranges.has(key)) { setFacts({ key, facts: ranges.get(key)! }); setError(null); return; }
    let alive = true;
    setError(null);
    api<InsightsDTO>(`/insights?from=${weeks[0]}&to=${weeks.at(-1)}`)
      .then((d) => { const f = unpackFacts(d); ranges.set(key, f); if (alive) setFacts({ key, facts: f }); })
      .catch((e) => { if (alive) setError(e instanceof Offline ? "الفترة المختارة تحتاج اتصالاً بالإنترنت." : errorText(e)); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const model = useMemo(() => (facts?.key === key && data ? buildModel(data, facts.facts) : null), [facts, key, data]);
  return { model, error };
}
