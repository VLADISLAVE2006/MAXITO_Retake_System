import { useMobileLayout } from "@/components/layout/useMobileLayout";
import { useTeacherSchedulePeriod } from "@/components/teacher/useTeacherSchedulePeriod";
import { useCalendar } from "../useCalendar";
import { useEffect, useMemo, useState } from "react";

import { api, ApiError, type AdminRetakeResult, type RetakeCreate, type RetakeRead } from "@/api";
import { addDaysIso, hasDayNotice, moscowToday, weekDates } from "@/schedule";
import { useSession } from "@/api/sessionContext";
export interface AssignmentOptions {
  disciplineId: number | undefined;
  teacherId: number | undefined;
  retakes: Pick<RetakeRead, "date" | "time_slot" | "responsible_teacher_id" | "status">[];
  editing?: AdminRetakeResult;
  admin?: boolean;
  initialDate?: string;
  onSubmit: (data: RetakeCreate) => Promise<void>;
}

function skipSunday(date: string) {
  return new Date(date).getUTCDay() === 0 ? addDaysIso(date, 1) : date;
}

export function useRetakeAssignment({
  disciplineId,
  teacherId,
  retakes,
  editing,
  admin,
  initialDate,
  onSubmit,
}: AssignmentOptions) {
  const { user, timeSlots } = useSession();
  const todayIso = moscowToday();
  const firstDate = skipSunday(addDaysIso(todayIso, 1));
  const [audNumber, setAudNumber] = useState(editing?.aud_number ?? "");
  const [projectedCount, setProjectedCount] = useState(editing?.projected_count ?? 30);
  const [date, setDate] = useState(() => {
    if (editing) return editing.date;
    const preferred = initialDate || addDaysIso(todayIso, 2);
    return preferred < firstDate ? firstDate : skipSunday(preferred);
  });
  const mobile = useMobileLayout();
  const [timeSlotId, setTimeSlotId] = useState(editing?.time_slot.id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const week = weekDates(date);
  const canSelectDate = (day: string) => day >= firstDate && day !== week[6];
  const dateAllowed = canSelectDate(date);
  const calendar = useCalendar(
    teacherId === undefined ? undefined : admin ? teacherId : "teacher",
    week[0],
    week[6],
  );
  const selectedSlot =
    timeSlots.find((s) => s.id === timeSlotId) ?? (mobile ? undefined : timeSlots[0]);
  const myRetakes = useMemo(
    () => retakes.filter((r) => r.responsible_teacher_id === teacherId && r.status === "scheduled"),
    [retakes, teacherId],
  );
  const events = useMemo(
    () =>
      calendar.events.filter(
        (e) => e.date === date && (e.event_type !== "retake" || e.id !== editing?.id),
      ),
    [calendar.events, date, editing?.id],
  );
  const occupiedSlotIds = useMemo(() => {
    const ids = new Set(myRetakes.filter((r) => r.date === date).map((r) => r.time_slot.id));
    for (const event of events) if (event.blocks_retake) ids.add(event.time_slot.id);
    return ids;
  }, [myRetakes, date, events]);

  const { periodActive } = useTeacherSchedulePeriod(user?.role === "teacher" && !editing);

  const availabilityKey = [admin ? "admin" : "teacher", disciplineId, date].join("/");
  const [availability, setAvailability] = useState<{
    key: string;
    results: Record<number, number | null>;
  }>();
  const results = availability?.key === availabilityKey ? availability.results : {};
  const showAvailability =
    !!teacherId && !calendar.loading && !calendar.failed && !!disciplineId && dateAllowed;
  useEffect(() => {
    if (!showAvailability || !disciplineId) return;
    const controller = new AbortController();
    const { signal } = controller;

    const client = admin ? api.admin : api.teacher;
    client
      .availability(disciplineId, date, { signal })

      .then((rows) => {
        if (signal.aborted) return;
        const bySlot = new Map(rows.map((row) => [row.time_slot_id, row.availability_percentage]));
        setAvailability({
          key: availabilityKey,
          results: Object.fromEntries(
            timeSlots.map((slot) => [slot.id, bySlot.get(slot.id) ?? null]),
          ),
        });
      })
      .catch(() => {
        if (!signal.aborted)
          setAvailability({
            key: availabilityKey,
            results: Object.fromEntries(timeSlots.map((slot) => [slot.id, null])),
          });
      });
    return () => controller.abort();
  }, [admin, showAvailability, disciplineId, date, timeSlots, availabilityKey]);

  const lateSlots = new Set(
    timeSlots.filter((slot) => !hasDayNotice(date, slot.start_time)).map((slot) => slot.id),
  );
  const canSubmit = !!(
    periodActive &&
    !calendar.loading &&
    !calendar.failed &&
    selectedSlot &&
    teacherId &&
    disciplineId &&
    audNumber.trim() &&
    !lateSlots.has(selectedSlot.id) &&
    !occupiedSlotIds.has(selectedSlot.id) &&
    dateAllowed &&
    !submitting
  );
  async function handleSubmit() {
    if (!canSubmit || !selectedSlot || !disciplineId) return;
    if (!hasDayNotice(date, selectedSlot.start_time)) {
      setError("До начала пары осталось меньше 24 часов. Выберите другое время.");
      return;
    }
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
      setError(
        err instanceof ApiError
          ? err.message
          : editing
            ? "Не удалось изменить пересдачу"
            : "Не удалось назначить пересдачу",
      );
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
    setDate: (next: string) => {
      setError(null);
      const nextDate = next < firstDate ? firstDate : skipSunday(next);
      if (mobile && nextDate !== date) setTimeSlotId(undefined);
      setDate(nextDate);
    },
    setTimeSlotId: (id: number) => {
      setError(null);
      setTimeSlotId(id);
    },
    submitting,
    error,
    firstDate,
    canSelectDate,
    selectedSlot,
    lateSlots,
    availability: showAvailability ? results : undefined,
    week,
    weekEvents: [
      ...calendar.events,
      ...myRetakes
        .filter(
          (r) =>
            !calendar.events.some(
              (e) =>
                e.event_type === "retake" && e.date === r.date && e.time_slot.id === r.time_slot.id,
            ),
        )
        .map((r) => ({ ...r, event_type: "retake" as const })),
    ],
    calendar: { ...calendar, events },
    occupiedSlotIds,
    handleSubmit,
    canSubmit,
  };
}
