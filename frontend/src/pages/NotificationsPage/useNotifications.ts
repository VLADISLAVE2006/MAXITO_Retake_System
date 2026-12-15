import { useEffect, useState } from "react";
import { useNotificationClient } from "@/api/useNotificationClient";
import type { NotificationRead } from "@/api/types";
export function useNotifications() {
  const client = useNotificationClient();
  const [items, setItems] = useState<NotificationRead[] | null>(client ? null : []);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<number | "all" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    client
      .list({}, { signal: controller.signal })
      .then(setItems)
      .catch(() => {
        if (!controller.signal.aborted) setError("Не удалось загрузить уведомления");
      });
    return () => controller.abort();
  }, [client, attempt]);

  async function markRead(id: number | "all") {
    if (!client) return;
    setPending(id);
    setError("");
    try {
      if (id === "all") {
        await client.markAllRead();
        setItems((current) => current?.map((item) => ({ ...item, is_read: true })) ?? null);
      } else {
        const updated = await client.markRead(id);
        setItems((current) => current?.map((item) => (item.id === id ? updated : item)) ?? null);
      }
    } catch {
      setError("Не удалось отметить уведомления как прочитанные. Попробуйте ещё раз.");
    } finally {
      setPending(null);
    }
  }

  function retry() {
    setError("");
    setAttempt((n) => n + 1);
  }
  return { items, error, pending, markRead, retry };
}
