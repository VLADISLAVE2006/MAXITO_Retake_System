import { useCalendar } from "../useCalendar";
import { useEffect, useMemo, useState } from "react";

import {
  api,
  ApiError,
  type SchedulePeriodRead,
  type AdminRetakeResult,
  type RetakeCreate,
  type RetakeRead,
} from "@/api";
import { addDaysIso, hasDayNotice, moscowToday } from "@/schedule";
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
  const tomorrow = addDaysIso(todayIso, 1);
  const [audNumber, setAudNumber] = useState(editing?.aud_number ?? "");
  const [projectedCount, setProjectedCount] = useState(editing?.projected_count ?? 30);
  const [date, setDate] = useState(
    () =>
      editing?.date ??
      (initialDate ? (initialDate < tomorrow ? tomorrow : initialDate) : addDaysIso(todayIso, 2)),
  );
  const [timeSlotId, setTimeSlotId] = useState<number>(
    () => editing?.time_slot.id ?? timeSlots[0]?.id ?? 1,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calendar = useCalendar(
    teacherId === undefined ? undefined : admin ? teacherId : "teacher",
    date,
    date,
  );
  const selectedSlot = timeSlots.find((s) => s.id === timeSlotId) ?? timeSlots[0];
  const myRetakes = useMemo(
    () => retakes.filter((r) => r.responsible_teacher_id === teacherId && r.status === "scheduled"),
    [retakes, teacherId],
  );
  const events = useMemo(
    () => calendar.events.filter((e) => e.event_type !== "retake" || e.id !== editing?.id),
    [calendar.events, editing?.id],
  );
  const occupiedSlotIds = useMemo(() => {
    const ids = new Set(myRetakes.filter((r) => r.date === date).map((r) => r.time_slot.id));
    for (const event of events) if (event.blocks_retake) ids.add(event.time_slot.id);
    return ids;
  }, [myRetakes, date, events]);

  const [period, setPeriod] = useState<SchedulePeriodRead | null>();
  const checkPeriod = user?.role === "teacher" && !editing;
  useEffect(() => {
    if (!checkPeriod) return;
    const controller = new AbortController();
    api.teacher
      .schedulePeriod({ signal: controller.signal })
      .then(setPeriod)
      .catch(() => {
        if (!controller.signal.aborted) setPeriod(null);
      });
    return () => controller.abort();
  }, [checkPeriod]);
  const periodActive =
    !checkPeriod ||
    !!(
      period?.start_date &&
      period.end_date &&
      period.start_date <= todayIso &&
      todayIso <= period.end_date
    );

  const [results, setResults] = useState<Record<number, number | null>>({});
  const showAvailability =
    !!teacherId && !calendar.loading && !calendar.failed && !!disciplineId && date >= tomorrow;
  useEffect(() => {
    if (!showAvailability || !disciplineId) return;
    const controller = new AbortController();
    const { signal } = controller;
    setResults({});
    const client = admin ? api.admin : api.teacher;
    client
      .availability(disciplineId, date, { signal })
      .then((rows) => {
        if (signal.aborted) return;
        const bySlot = new Map(rows.map((row) => [row.time_slot_id, row.availability_percentage]));
        setResults(
          Object.fromEntries(timeSlots.map((slot) => [slot.id, bySlot.get(slot.id) ?? null])),
        );
      })
      .catch((err) => {
        if (signal.aborted) return;
        const legacy = !admin && err instanceof ApiError && err.status === 404;
        for (const slot of timeSlots) {
          if (occupiedSlotIds.has(slot.id)) continue;
          const update = (percent: number | null) => {
            if (!signal.aborted) setResults((prev) => ({ ...prev, [slot.id]: percent }));
          };
          if (!legacy) update(null);
          else
            api.teacher
              .recommendations(
                { discipline_id: disciplineId, date, time_slot_id: slot.id },
                { signal },
              )
              .then((row) => update(row.availability_percentage))
              .catch(() => update(null));
        }
      });
    return () => controller.abort();
  }, [admin, showAvailability, disciplineId, date, timeSlots, occupiedSlotIds]);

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
    date >= tomorrow &&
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
      setDate(next);
    },
    setTimeSlotId: (id: number) => {
      setError(null);
      setTimeSlotId(id);
    },
    submitting,
    error,
    tomorrow,
    selectedSlot,
    period: checkPeriod ? period : undefined,
    periodActive,
    lateSlots,
    availability: showAvailability ? results : undefined,
    myRetakes,
    calendar: { ...calendar, events },
    occupiedSlotIds,
    handleSubmit,
    canSubmit,
  };
}
