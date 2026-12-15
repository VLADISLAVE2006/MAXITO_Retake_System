import { useEffect, useState } from "react";
import { api } from "@/api/client";
import type { NotificationRead } from "@/api/types";
export function useNotifications(student: boolean) {
  const [items, setItems] = useState<NotificationRead[] | null>(student ? null : []);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<number | "all" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!student) return;
    const controller = new AbortController();
    api.student.notifications
      .list({}, { signal: controller.signal })
      .then(setItems)
      .catch(() => {
        if (!controller.signal.aborted) setError("Не удалось загрузить уведомления");
      });
    return () => controller.abort();
  }, [student, attempt]);

  async function markRead(id: number | "all") {
    setPending(id);
    setError("");
    try {
      if (id === "all") {
        await api.student.notifications.markAllRead();
        setItems((current) => current?.map((item) => ({ ...item, is_read: true })) ?? null);
      } else {
        const updated = await api.student.notifications.markRead(id);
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
