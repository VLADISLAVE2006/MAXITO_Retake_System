import { Alert, Button } from "antd";
import { useEffect, useState, type ReactNode } from "react";
import { sessionEvents, api, getAccessToken } from "./client";
import type { CurrentUserRead, TimeSlotRead } from "./types";

import { SessionContext } from "./sessionContext";
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUserRead | null>(null);
  const [timeSlots, setTimeSlots] = useState<TimeSlotRead[]>([]);
  const [loading, setLoading] = useState(() => getAccessToken() !== null);

  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  function retry() {
    setFailed(false);
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const expire = () => {
      setFailed(false);
      setUser(null);
      setTimeSlots([]);
      setLoading(false);
    };
    sessionEvents.addEventListener("expired", expire);
    const token = getAccessToken();
    const { signal } = controller;
    if (token)
      void Promise.all([api.auth.me({ signal }), api.timeSlots.list({ signal })])
        .then(([me, slots]) => {
          if (signal.aborted || getAccessToken() !== token) return;
          setUser(me);
          setTimeSlots(slots);
        })
        .catch(() => {
          if (!signal.aborted && getAccessToken() === token) setFailed(true);
        })
        .finally(() => {
          if (!signal.aborted) setLoading(false);
        });
    return () => {
      controller.abort();
      sessionEvents.removeEventListener("expired", expire);
    };
  }, [attempt]);

  async function login(email: string, password: string) {
    await api.auth.login({ email, password });
    retry();
  }

  function logout() {
    api.auth.logout();
    setFailed(false);
    setTimeSlots([]);
    setUser(null);
  }

  if (failed) {
    return (
      <main className="page shell">
        <Alert
          type="error"
          title="Не удалось загрузить данные сессии"
          description="Проверьте подключение и повторите попытку."
          action={
            <>
              <Button onClick={retry}>Повторить</Button>
              <Button type="link" onClick={logout}>
                Выйти
              </Button>
            </>
          }
        />
      </main>
    );
  }

  return (
    <SessionContext.Provider value={{ user, timeSlots, loading, login, logout }}>
      {children}
    </SessionContext.Provider>
  );
}
