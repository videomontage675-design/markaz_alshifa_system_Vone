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
export const resetInsights = () => { mem = null; };

export function useModel(): { model: Model | null; error: string | null; staleAt: string | null } {
  const { data } = useSync();
  const [state, setState] = useState(mem);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (mem && !mem.staleAt && Date.now() - mem.at < FRESH_MS) return;
    let alive = true;
    const put = (next: NonNullable<typeof mem>) => { if (alive) { mem = next; setState(next); } };
    void (async () => {
      const cached = mem ? undefined : await loadCached<InsightsDTO>(KEY).catch(() => undefined);
      if (cached) put({ facts: unpackFacts(cached.value), at: 0, staleAt: null });
      try {
        const fresh = await api<InsightsDTO>("/insights");
        put({ facts: unpackFacts(fresh), at: Date.now(), staleAt: null });
        if (alive) await saveCached(KEY, fresh).catch(() => undefined);
      } catch (e) {
        if (!alive) return;
        if (mem && e instanceof Offline) put({ ...mem, at: 0, staleAt: cached?.at ?? mem.staleAt ?? new Date(mem.at || Date.now()).toISOString() });
        else setError(errorText(e));
      }
    })();
    return () => { alive = false; };
  }, []);
  const model = useMemo(() => (state && data ? buildModel(data, state.facts) : null), [state, data]);
  return { model, error, staleAt: state?.staleAt ?? null };
}
