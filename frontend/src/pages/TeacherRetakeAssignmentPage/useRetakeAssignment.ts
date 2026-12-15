import { useState } from "react";

import { ApiError, type RetakeCreate, type RetakeRead } from "@/api";
import { addDaysIso, moscowToday } from "@/schedule";
import { useSession } from "@/api/sessionContext";
export interface AssignmentOptions {
  disciplineId: number | undefined;
  teacherId: number | undefined;
  retakes: Pick<RetakeRead, "date" | "time_slot" | "responsible_teacher_id" | "status">[];
  initialDate?: string;
  onSubmit: (data: RetakeCreate) => Promise<void>;
}

export function useRetakeAssignment({
  disciplineId,
  teacherId,
  retakes,
  initialDate,
  onSubmit,
}: AssignmentOptions) {
  const { timeSlots } = useSession();
  const todayIso = moscowToday();
  const tomorrow = addDaysIso(todayIso, 1);
  const [audNumber, setAudNumber] = useState("А-219");
  const [projectedCount, setProjectedCount] = useState(30);
  const [date, setDate] = useState(() =>
    initialDate ? (initialDate < tomorrow ? tomorrow : initialDate) : addDaysIso(todayIso, 2),
  );
  const [timeSlotId, setTimeSlotId] = useState<number>(() => timeSlots[0]?.id ?? 1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSlot = timeSlots.find((s) => s.id === timeSlotId) ?? timeSlots[0];
  const myRetakes = retakes.filter(
    (r) => r.responsible_teacher_id === teacherId && r.status === "scheduled",
  );
  const occupiedSlotIds = new Set(
    myRetakes.filter((r) => r.date === date).map((r) => r.time_slot.id),
  );

  const canSubmit = !!(
    selectedSlot &&
    teacherId &&
    disciplineId &&
    audNumber.trim() &&
    !occupiedSlotIds.has(selectedSlot.id) &&
    date >= tomorrow &&
    !submitting
  );
  async function handleSubmit() {
    if (!canSubmit || !selectedSlot || !disciplineId) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        discipline_id: disciplineId,
        date,
        time_slot_id: selectedSlot.id,
        aud_number: audNumber.trim(),
        projected_count: projectedCount,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось назначить пересдачу");
    } finally {
      setSubmitting(false);
    }
  }
  return {
    timeSlots,
    audNumber,
    setAudNumber,
    projectedCount,
    setProjectedCount,
    date,
    setDate,
    setTimeSlotId,
    submitting,
    error,
    tomorrow,
    selectedSlot,
    myRetakes,
    occupiedSlotIds,
    handleSubmit,
    canSubmit,
  };
}
