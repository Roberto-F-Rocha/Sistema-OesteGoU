import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { socket } from "@/services/socket";

export function featureError(error: unknown) { return (error as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Não foi possível concluir. Tente novamente."; }
export function useFeatureData<T>(endpoint: string, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const reload = useCallback(async () => {
    const id = ++generation.current;
    try { const response = await api.get<T>(endpoint); if (id === generation.current) { setData(response.data); setError(""); } }
    catch (cause) { if (id === generation.current) setError(featureError(cause)); }
    finally { if (id === generation.current) setLoading(false); }
  }, [endpoint]);
  useEffect(() => {
    setLoading(true); void reload();
    const refresh = () => void reload();
    const events = ["operation:updated", "route:occupancy-updated", "notification:new"];
    events.forEach((event) => socket.on(event, refresh));
    const timer = window.setInterval(refresh, 30000);
    return () => { invalidate(); window.clearInterval(timer); events.forEach((event) => socket.off(event, refresh)); };
  }, [reload, invalidate]);
  return { data, loading, error, reload, setData };
}
