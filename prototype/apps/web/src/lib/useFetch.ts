// قراءة من الخادم مع نسخة محفوظة على الجهاز: تعمل الشاشة بآخر بيانات محفوظة إن ضعف الاتصال (ق-08).
import { useCallback, useEffect, useState } from "react";
import { api, errorText, Offline } from "./api";
import { loadCached, saveCached } from "./store";

export function useFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [staleAt, setStaleAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      const cached = await loadCached<T>(path);
      if (cached && alive) setData(cached.value);
      try {
        const fresh = await api<T>(path);
        if (!alive) return;
        setData(fresh); setError(null); setStaleAt(null);
        await saveCached(path, fresh);
      } catch (e) {
        if (!alive) return;
        if (e instanceof Offline && cached) setStaleAt(cached.at);
        else { setError(errorText(e)); if (!cached) setData(null); }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, setData, error, staleAt, loading, reload };
}
