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
  const [editing, setEditing] = useState(false);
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
  async function updateRetake(data: Parameters<typeof api.admin.updateRetake>[1]) {
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api[role].updateRetake(selected.id, data);
      await refresh(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось обновить пересдачу");
    } finally {
      setSubmitting(false);
    }
  }
  return {
    editing,
    setEditing,
    cancelling,
    setCancelling,
    submitting,
    error,
    setError,
    handleCancelRetake,
    updateRetake,
  };
}
