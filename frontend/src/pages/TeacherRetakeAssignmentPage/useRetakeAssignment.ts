import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, api } from "@/api";
import { addDaysIso, moscowToday } from "@/schedule";
import { useSession } from "@/api/sessionContext";
import { useTeacherContext } from "@/components/teacher/useTeacherContext";
export function useRetakeAssignment(subjectId: string | undefined) {
  const { teacherId, disciplines, retakes, refresh } = useTeacherContext();
  const { timeSlots } = useSession();
  const navigate = useNavigate();

  const todayIso = moscowToday();
  const [disciplineId, setDisciplineId] = useState<number>(
    Number(subjectId) || disciplines[0]?.id || 0,
  );
  const [audNumber, setAudNumber] = useState("А-219");
  const [projectedCount, setProjectedCount] = useState(30);
  const [date, setDate] = useState(() => addDaysIso(todayIso, 2));
  const [timeSlotId, setTimeSlotId] = useState<number>(() => timeSlots[0]?.id ?? 1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tomorrow = addDaysIso(todayIso, 1);
  const selectedSlot = timeSlots.find((s) => s.id === timeSlotId) ?? timeSlots[0];
  const myRetakes = retakes.filter(
    (r) => r.responsible_teacher_id === teacherId && r.status === "scheduled",
  );
  const occupiedSlotIds = new Set(
    myRetakes.filter((r) => r.date === date).map((r) => r.time_slot.id),
  );

  const canSubmit = !!(
    selectedSlot &&
    disciplineId &&
    audNumber.trim() &&
    !occupiedSlotIds.has(selectedSlot.id) &&
    date >= tomorrow &&
    !submitting
  );
  async function handleSubmit() {
    if (!canSubmit || !selectedSlot) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.teacher.createRetake({
        discipline_id: disciplineId,
        date,
        time_slot_id: selectedSlot.id,
        aud_number: audNumber.trim(),
        projected_count: projectedCount,
      });
      await refresh(created);
      void navigate(`/teacher/retakes/${disciplineId}/${created.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось назначить пересдачу");
    } finally {
      setSubmitting(false);
    }
  }
  return {
    disciplines,
    timeSlots,
    disciplineId,
    setDisciplineId,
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
