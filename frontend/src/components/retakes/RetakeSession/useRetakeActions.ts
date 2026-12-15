import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, api, type AdminRetakeResult } from "@/api";
export function useRetakeActions(
  selected: AdminRetakeResult,
  role: "admin" | "teacher",
  refresh: (updated: AdminRetakeResult) => Promise<void> | void,
  back: string,
) {
  const navigate = useNavigate();

  const [cancelling, setCancelling] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function handleCancelRetake() {
    setSubmitting(true);
    setError(null);
    try {
      await api[role].cancelRetake(selected.id);
      await refresh({ ...selected, status: "cancelled" });
      setCancelling(false);
      void navigate(back, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось отменить пересдачу");
    } finally {
      setSubmitting(false);
    }
  }
  return {
    cancelling,
    setCancelling,
    submitting,
    error,
    setError,
    handleCancelRetake,
  };
}
