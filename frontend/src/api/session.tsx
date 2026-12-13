import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, api, getAccessToken } from "./client";
import type { CurrentUserRead, TimeSlotRead } from "./types";

interface SessionContextValue {
  user: CurrentUserRead | null;
  timeSlots: TimeSlotRead[];
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function formatTimeSlot(slot: TimeSlotRead): string {
  return `${slot.start_time.slice(0, 5)}–${slot.end_time.slice(0, 5)}`;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUserRead | null>(null);
  const [timeSlots, setTimeSlots] = useState<TimeSlotRead[]>([]);
  const [loading, setLoading] = useState(() => getAccessToken() !== null);

  async function loadAuthenticatedData() {
    const [me, slots] = await Promise.all([api.auth.me(), api.timeSlots.list()]);
    setUser(me);
    setTimeSlots(slots);
  }

  useEffect(() => {
    if (!getAccessToken()) return;
    let active = true;
    loadAuthenticatedData()
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          api.auth.logout();
        }
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function login(email: string, password: string) {
    await api.auth.login({ email, password });
    await loadAuthenticatedData();
  }

  function logout() {
    api.auth.logout();
    setUser(null);
  }

  return (
    <SessionContext.Provider value={{ user, timeSlots, loading, login, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return context;
}
