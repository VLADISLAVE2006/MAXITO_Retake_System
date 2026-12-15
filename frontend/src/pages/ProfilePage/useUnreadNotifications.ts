import { useEffect, useState } from "react";
import { useNotificationClient } from "@/api/useNotificationClient";
export function useUnreadNotifications(enabled = true) {
  const client = useNotificationClient();
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    if (!client || !enabled) return;
    const controller = new AbortController();
    client
      .list({ unread_only: true }, { signal: controller.signal })
      .then((items) => setUnread(items.length > 0))
      .catch(() => {
        if (!controller.signal.aborted) setUnread(false);
      });
    return () => controller.abort();
  }, [client, enabled]);
  return enabled && !!client && unread;
}
