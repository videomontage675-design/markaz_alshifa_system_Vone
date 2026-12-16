// قراءة من الخادم مع نسخة محفوظة على الجهاز: تعمل الشاشة بآخر بيانات محفوظة إن ضعف الاتصال (ق-08).
// وتُعاد القراءة بهدوء كلما جُدّدت بيانات الجهاز والصفحة مفتوحة (sync.ts): يبقى المعروض حتى يصل الجديد.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText, Offline } from "./api";
import { loadCached, saveCached } from "./store";
import { useSync } from "./sync";

export function useFetch<T>(path: string | null) {
  const { pulse } = useSync();
  const [data, show] = useState<T | null>(null);
  /** يزيد مع كل تغيير للمعروض: قراءة هادئة بدأت قبله لا تمحوه */
  const version = useRef(0);
  const setData = useCallback((value: T | null) => { version.current++; show(value); }, []);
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
  }, [path, tick, setData]);

  const seen = useRef(pulse);
  useEffect(() => {
    if (!path || seen.current === pulse) return;
    seen.current = pulse;
    let alive = true;
    const at = version.current;
    void api<T>(path).then(async (fresh) => {
      if (!alive || at !== version.current) return;
      setData(fresh); setError(null); setStaleAt(null);
      await saveCached(path, fresh);
    }).catch(() => undefined); // يبقى ما كان معروضاً، وحال الاتصال في الشريط العلوي
    return () => { alive = false; };
  }, [path, pulse, setData]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, setData, error, staleAt, loading, reload };
}
