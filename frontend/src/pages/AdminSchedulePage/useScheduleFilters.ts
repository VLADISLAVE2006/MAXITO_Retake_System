import { useLocation, useSearchParams } from "react-router";
import { moscowToday } from "@/schedule";
import type { AdminCalendarRetake as Entry } from "@/api";
export function useScheduleFilters(rows: Entry[]) {
  const [params, setParams] = useSearchParams();
  const sessions = params.get("tab") === "sessions";
  const { state } = useLocation();
  const subject = Number(params.get("discipline")) || undefined;
  const parsed = new Date(params.get("date") + "T12:00:00");
  const day = Number.isNaN(parsed.getTime()) ? new Date(moscowToday() + "T12:00:00") : parsed;
  const teacher = Number(params.get("teacher")) || undefined;
  const group = Number(params.get("group")) || undefined;
  function change(key: string, value: number | string | undefined) {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(key);
    else next.set(key, String(value));
    setParams(next, { replace: key !== "create" || value === undefined, state });
  }
  const filtered = rows.filter(
    (e) =>
      (!subject || subject === e.discipline_id) &&
      (!teacher || teacher === e.responsible_teacher_id) &&
      (!group || e.groups.some((g) => g.id === group)),
  );
  function showDate(date: string) {
    setParams(sessions ? { date, tab: "sessions" } : { date }, { replace: true });
  }
  return {
    day,
    subject,
    teacher,
    group,
    creating: params.has("create"),
    back: sessions ? "/admin/retakes?tab=sessions" : "/admin/retakes",
    disciplineName: state?.disciplineName,
    change,
    showDate,
    filtered,
  };
}
