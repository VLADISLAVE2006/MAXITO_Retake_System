import { useCallback, useEffect, useState } from "react";
import { ApiError, api, type RegistrationRead, type RetakeRead } from "@/api";

import { retakeReadToSlot } from "@/api/studentAdapter";
export function useSubjectRegistration(
  debtId: number,
  registrations: RegistrationRead[],
  onRefresh: () => Promise<void>,
) {
  const [available, setAvailable] = useState<RetakeRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeReg = registrations.find(
    (reg) => reg.student_debt_id === debtId && reg.status === "active",
  );

  const loadRetakes = useCallback(
    (signal?: AbortSignal) =>
      api.student
        .availableRetakes(debtId, { signal })
        .then(setAvailable)
        .catch((err: unknown) => {
          if (!signal?.aborted)
            setError(err instanceof ApiError ? err.message : "Не удалось загрузить даты пересдачи");
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        }),
    [debtId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRetakes(controller.signal);
    return () => controller.abort();
  }, [loadRetakes]);

  const bookingSlot = activeReg ? retakeReadToSlot(activeReg.retake, debtId) : undefined;
  const optionSlots = available.map((r) => retakeReadToSlot(r, debtId));
  // Include active booking in options if it is no longer in availableRetakes (e.g. already started)
  const allOptions =
    bookingSlot && !optionSlots.some((slot) => slot.id === bookingSlot.id)
      ? [bookingSlot, ...optionSlots]
      : optionSlots;
  async function refreshRegistration() {
    setLoading(true);
    await Promise.all([onRefresh(), loadRetakes()]);
  }

  async function mutate(action: () => Promise<unknown>, message: string) {
    setSubmitting(true);
    setError(null);
    try {
      await action();
      await refreshRegistration();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : message);
      if (err instanceof ApiError && err.status === 409) await refreshRegistration();
    } finally {
      setSubmitting(false);
    }
  }
  function handleBookOrTransfer(targetRetakeId: number) {
    const target = { day_retake_id: targetRetakeId };
    return mutate(
      () =>
        activeReg
          ? api.student.registrations.transfer(activeReg.id, target)
          : api.student.registrations.create({ student_debt_id: debtId, ...target }),
      "Не удалось выполнить запись",
    );
  }
  function handleCancel() {
    if (activeReg)
      return mutate(
        () => api.student.registrations.cancel(activeReg.id),
        "Не удалось отменить запись",
      );
  }
  return {
    available,
    loading,
    submitting,
    error,
    activeReg,
    bookingSlot,
    allOptions,
    handleBookOrTransfer,
    handleCancel,
  };
}
