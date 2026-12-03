import { DependencyList, useCallback, useEffect, useState } from "react";
import { api, errMsg } from "../services/api";

export function useFetch<T = any>(url: string | null, params?: any, deps: DependencyList = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const key = JSON.stringify(params || {});
  const load = useCallback(() => {
    if (!url) return;
    setLoading(true);
    setError("");
    api.get(url, { params: JSON.parse(key) })
      .then((r) => setData(r.data))
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key, ...deps]);
  useEffect(load, [load]);
  return { data, loading, error, reload: load };
}
