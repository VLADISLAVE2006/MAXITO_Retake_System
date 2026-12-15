import { useEffect, useState, type ReactNode } from "react";
import { sessionEvents, api, getAccessToken } from "./client";
import type { CurrentUserRead, TimeSlotRead } from "./types";

import { SessionContext } from "./sessionContext";
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUserRead | null>(null);
  const [timeSlots, setTimeSlots] = useState<TimeSlotRead[]>([]);
  const [loading, setLoading] = useState(() => getAccessToken() !== null);

  async function loadAuthenticatedData(signal?: AbortSignal) {
    const token = getAccessToken();
    const [me, slots] = await Promise.all([
      api.auth.me({ signal }),
      api.timeSlots.list({ signal }),
    ]);
    if (signal?.aborted || getAccessToken() !== token) return;
    setUser(me);
    setTimeSlots(slots);
  }

  useEffect(() => {
    const controller = new AbortController();
    const expire = () => {
      setUser(null);
      setTimeSlots([]);
      setLoading(false);
    };
    sessionEvents.addEventListener("expired", expire);
    if (getAccessToken())
      void loadAuthenticatedData(controller.signal)
        .catch(() => {
          if (!controller.signal.aborted) setUser(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    return () => {
      controller.abort();
      sessionEvents.removeEventListener("expired", expire);
    };
  }, []);

  async function login(email: string, password: string) {
    await api.auth.login({ email, password });
    await loadAuthenticatedData();
  }

  function logout() {
    api.auth.logout();
    setTimeSlots([]);
    setUser(null);
  }

  return (
    <SessionContext.Provider value={{ user, timeSlots, loading, login, logout }}>
      {children}
    </SessionContext.Provider>
  );
}
