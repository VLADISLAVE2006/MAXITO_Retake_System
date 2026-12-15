import { createContext, useContext } from "react";
import type { CurrentUserRead, TimeSlotRead } from "./types";
interface SessionContextValue {
  user: CurrentUserRead | null;
  timeSlots: TimeSlotRead[];
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return context;
}
