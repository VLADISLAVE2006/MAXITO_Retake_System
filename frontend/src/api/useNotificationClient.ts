import { api } from "./client";
import { useSession } from "./sessionContext";

export function useNotificationClient() {
  const { user } = useSession();
  return user && user.role !== "admin" ? api[user.role].notifications : undefined;
}
