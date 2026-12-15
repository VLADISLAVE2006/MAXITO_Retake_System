import { useEffect, useState } from "react";
import { api } from "@/api/client";
export function useUnreadNotifications(student: boolean) {
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    if (!student) return;
    const controller = new AbortController();
    api.student.notifications
      .list({ unread_only: true }, { signal: controller.signal })
      .then((items) => setUnread(items.length > 0))
      .catch(() => {
        if (!controller.signal.aborted) setUnread(false);
      });
    return () => controller.abort();
  }, [student]);
  return unread;
}
