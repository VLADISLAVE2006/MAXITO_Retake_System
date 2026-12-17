import { useState } from "react";
import { api, ApiError, type RegistrationRead, type ApplyRecommendationItem } from "@/api";
import { planChanges, retakeReadToSlot } from "@/api/studentAdapter";
import type { SchedulePhase, Slot } from "@/schedule";
import type { ScheduleCourse } from "@/components/schedule/ScheduleFilters";

function buildDraftSchedule(bookings: Slot[], proposed: Slot[]) {
  const ids = new Set(proposed.map((s) => s.debtId));
  return [...bookings.filter((s) => !ids.has(s.debtId)), ...proposed].sort(
    (a, b) => a.date.localeCompare(b.date) || a.period - b.period,
  );
}
export function useSchedulePlanner(
  courses: ScheduleCourse[],
  registrations: RegistrationRead[],
  onApplied: (rows: RegistrationRead[]) => void,
) {
  const [phase, setPhase] = useState<SchedulePhase>("empty");
  const [selected, setSelected] = useState<number[]>([]);
  const [keep, setKeep] = useState(true);
  const [draft, setDraft] = useState<Slot[]>([]);
  const [changes, setChanges] = useState<ApplyRecommendationItem[]>([]);
  const [view, setView] = useState<{ day: string; debtId?: number }>();
  const [alternatives, setAlternatives] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const bookings = registrations
    .filter((r) => r.status === "active")
    .map((r) => retakeReadToSlot(r.retake, r.student_debt_id));
  const entries = phase === "draft" ? draft : bookings;
  const slot = entries.find((e) => e.debtId === view?.debtId) ?? entries[0];
  function showSlot(next: Slot) {
    setView({ day: next.date, debtId: next.debtId });
    setAlternatives(false);
  }
  function choose() {
    setError("");
    setNotice("");
    setPhase("select");
  }
  async function generate() {
    if (busy || !selected.length) return false;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.student.recommendations({
        debt_ids: selected,
        allow_transfer: !keep,
      });
      const missing = courses.filter((c) => result.unassigned_debt_ids.includes(c.id));
      const notes = [
        result.timed_out ? "Время подбора истекло. Показан лучший найденный вариант." : "",
        missing.length
          ? "Не удалось подобрать даты для следующих дисциплин — " +
            missing.map((c) => c.title).join(", ")
          : "",
      ];
      const proposed = result.items.map((i) => ({
        ...retakeReadToSlot(i.retake, i.student_debt_id),
        hasGap: i.has_gap,
        conflictingDiscipline: i.conflicting_discipline_name,
      }));
      if (!proposed.length) {
        setNotice(notes.join(" ").trim() || "Нет доступных дат");
        return false;
      }
      const items = planChanges(result.items, registrations);
      setDraft(buildDraftSchedule(bookings, proposed));
      setChanges(items);
      showSlot(proposed[0]);
      if (!items.length) notes.push("Изменений нет. Текущие записи сохранены.");
      setNotice(notes.filter(Boolean).join(" "));
      setPhase("draft");
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось получить рекомендации");
    } finally {
      setBusy(false);
    }
    return false;
  }
  async function apply() {
    if (busy || !changes.length) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.student.applyRecommendations({ items: changes });
      onApplied(result.registrations);
      setPhase("applied");
      setChanges([]);
      setAlternatives(false);
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Не удалось подтвердить применение. Проверьте записи перед повтором.",
      );
    } finally {
      setBusy(false);
    }
  }
  return {
    phase,
    selected,
    setSelected,
    keep,
    setKeep,
    view,
    setView,
    alternatives,
    setAlternatives,
    busy,
    error,
    notice,
    bookings,
    entries,
    slot,
    showSlot,
    choose,
    generate,
    apply,
    canSubmit:
      phase === "draft" ? changes.length > 0 : selected.length > 0 && selected.length <= 50,
  };
}
